import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type PointerEvent,
} from 'react'

type CropRect = {
  x: number
  y: number
  width: number
  height: number
}

type VideoDimensions = {
  width: number
  height: number
}

type AudioGraph = {
  context: AudioContext
  source: MediaElementAudioSourceNode
}

type VideoUploadEditorProps = {
  file: File
  editedFile?: File
  maxFileSizeBytes: number
  disabled?: boolean
  onEdited: (editedFile: File | null) => void
  onProcessingChange: (processing: boolean) => void
}

const MIME_TYPES = [
  'video/mp4;codecs="avc1.42E01E,mp4a.40.2"',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
]

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds)) return '0:00'
  const minutes = Math.floor(seconds / 60)
  const remainingSeconds = seconds % 60
  return `${minutes}:${remainingSeconds.toFixed(1).padStart(4, '0')}`
}

function cropFromPoints(
  start: { x: number; y: number },
  end: { x: number; y: number },
): CropRect {
  return {
    x: Math.min(start.x, end.x),
    y: Math.min(start.y, end.y),
    width: Math.abs(end.x - start.x),
    height: Math.abs(end.y - start.y),
  }
}

function evenCrop(rect: CropRect, dimensions: VideoDimensions): CropRect {
  const x = Math.floor(clamp(rect.x, 0, dimensions.width - 2) / 2) * 2
  const y = Math.floor(clamp(rect.y, 0, dimensions.height - 2) / 2) * 2
  const width = Math.floor(
    clamp(rect.width, 2, dimensions.width - x) / 2,
  ) * 2
  const height = Math.floor(
    clamp(rect.height, 2, dimensions.height - y) / 2,
  ) * 2

  if (width < 2 || height < 2) {
    throw new Error('Choose a crop area that is at least 2 pixels wide and high.')
  }

  return { x, y, width, height }
}

function makeEditKey(start: number, end: number, crop: CropRect): string {
  return [start, end, crop.x, crop.y, crop.width, crop.height]
    .map((value) => value.toFixed(2))
    .join(':')
}

function LocalVideoPreview({ file }: { file: File }) {
  const videoRef = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    const objectUrl = URL.createObjectURL(file)
    video.src = objectUrl
    return () => {
      video.pause()
      video.removeAttribute('src')
      video.load()
      URL.revokeObjectURL(objectUrl)
    }
  }, [file])

  return (
    <video
      aria-label={`Preview ${file.name}`}
      className="student-file-video"
      controls
      preload="metadata"
      ref={videoRef}
    />
  )
}

function waitForSeek(video: HTMLVideoElement, time: number): Promise<void> {
  if (Math.abs(video.currentTime - time) < 0.02) return Promise.resolve()

  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      cleanUp()
      reject(new Error('The video could not seek to the selected trim point.'))
    }, 5000)
    const cleanUp = () => {
      window.clearTimeout(timeout)
      video.removeEventListener('seeked', onSeeked)
      video.removeEventListener('error', onError)
    }
    const onSeeked = () => {
      cleanUp()
      resolve()
    }
    const onError = () => {
      cleanUp()
      reject(new Error('The video could not seek to the selected trim point.'))
    }

    video.addEventListener('seeked', onSeeked, { once: true })
    video.addEventListener('error', onError, { once: true })
    video.currentTime = time
  })
}

export default function VideoUploadEditor({
  file,
  editedFile,
  maxFileSizeBytes,
  disabled = false,
  onEdited,
  onProcessingChange,
}: VideoUploadEditorProps) {
  const editorId = useId()
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const pointerStart = useRef<{ x: number; y: number } | null>(null)
  const audioGraph = useRef<AudioGraph | null>(null)
  const animationFrame = useRef<number | null>(null)
  const [dimensions, setDimensions] = useState<VideoDimensions>({
    width: 0,
    height: 0,
  })
  const [crop, setCrop] = useState<CropRect | null>(null)
  const [duration, setDuration] = useState(0)
  const [trimStart, setTrimStart] = useState(0)
  const [trimEnd, setTrimEnd] = useState(0)
  const [playhead, setPlayhead] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [processingProgress, setProcessingProgress] = useState(0)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [savedEditKey, setSavedEditKey] = useState('')

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    const objectUrl = URL.createObjectURL(file)
    video.src = objectUrl
    return () => {
      video.pause()
      video.removeAttribute('src')
      video.load()
      URL.revokeObjectURL(objectUrl)
    }
  }, [file])

  const drawPreview = useCallback(() => {
    const video = videoRef.current
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!video || !canvas || !context || video.videoWidth === 0) return

    if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
      canvas.width = video.videoWidth
      canvas.height = video.videoHeight
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height)

    const selectedCrop = crop
      ?? { x: 0, y: 0, width: canvas.width, height: canvas.height }
    const right = selectedCrop.x + selectedCrop.width
    const bottom = selectedCrop.y + selectedCrop.height
    context.fillStyle = 'rgba(18, 15, 40, 0.58)'
    context.fillRect(0, 0, selectedCrop.x, canvas.height)
    context.fillRect(right, 0, canvas.width - right, canvas.height)
    context.fillRect(selectedCrop.x, 0, selectedCrop.width, selectedCrop.y)
    context.fillRect(
      selectedCrop.x,
      bottom,
      selectedCrop.width,
      canvas.height - bottom,
    )
    context.strokeStyle = '#ffffff'
    context.lineWidth = Math.max(2, canvas.width / 400)
    context.strokeRect(
      selectedCrop.x,
      selectedCrop.y,
      selectedCrop.width,
      selectedCrop.height,
    )
  }, [crop])

  useEffect(() => {
    drawPreview()
  }, [drawPreview, dimensions, playhead])

  useEffect(() => () => {
    if (animationFrame.current !== null) {
      window.cancelAnimationFrame(animationFrame.current)
    }
    if (audioGraph.current) {
      audioGraph.current.source.disconnect()
      void audioGraph.current.context.close()
    }
  }, [])

  const selectedCrop = crop
    ?? { x: 0, y: 0, width: dimensions.width, height: dimensions.height }
  const editKey = duration > 0
    ? makeEditKey(trimStart, trimEnd, selectedCrop)
    : ''
  const trimIsValid =
    trimStart >= 0 &&
    trimEnd <= duration &&
    trimEnd - trimStart >= 0.1
  const cropIsChanged =
    selectedCrop.x !== 0 ||
    selectedCrop.y !== 0 ||
    selectedCrop.width !== dimensions.width ||
    selectedCrop.height !== dimensions.height
  const trimIsChanged = trimStart > 0.01 || trimEnd < duration - 0.01
  const hasChanges = cropIsChanged || trimIsChanged
  const copyIsCurrent = Boolean(editedFile && savedEditKey === editKey)

  function updateCrop(nextCrop: CropRect) {
    const maxWidth = Math.max(2, dimensions.width)
    const maxHeight = Math.max(2, dimensions.height)
    const width = clamp(Math.round(nextCrop.width), 2, maxWidth)
    const height = clamp(Math.round(nextCrop.height), 2, maxHeight)
    const normalized = {
      x: clamp(Math.round(nextCrop.x), 0, maxWidth - width),
      y: clamp(Math.round(nextCrop.y), 0, maxHeight - height),
      width,
      height,
    }
    setCrop(normalized)
    onEdited(null)
    setSavedEditKey('')
    drawPreview()
  }

  function updateCropField(field: keyof CropRect, value: number) {
    if (!Number.isFinite(value)) return
    updateCrop({ ...selectedCrop, [field]: value })
  }

  function pointFromPointer(event: PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current
    if (!canvas || dimensions.width === 0 || dimensions.height === 0) {
      return null
    }
    const rect = canvas.getBoundingClientRect()
    return {
      x: clamp(
        Math.round(((event.clientX - rect.left) / rect.width) * dimensions.width),
        0,
        dimensions.width,
      ),
      y: clamp(
        Math.round(((event.clientY - rect.top) / rect.height) * dimensions.height),
        0,
        dimensions.height,
      ),
    }
  }

  function handlePointerDown(event: PointerEvent<HTMLCanvasElement>) {
    if (disabled || processing) return
    const point = pointFromPointer(event)
    if (!point) return
    event.currentTarget.setPointerCapture(event.pointerId)
    pointerStart.current = point
    onEdited(null)
    setSavedEditKey('')
  }

  function handlePointerMove(event: PointerEvent<HTMLCanvasElement>) {
    if (!pointerStart.current) return
    const point = pointFromPointer(event)
    if (!point) return
    const selected = cropFromPoints(pointerStart.current, point)
    if (selected.width >= 2 && selected.height >= 2) {
      const maxWidth = Math.max(2, dimensions.width)
      const maxHeight = Math.max(2, dimensions.height)
      const normalized = {
        x: clamp(selected.x, 0, maxWidth - selected.width),
        y: clamp(selected.y, 0, maxHeight - selected.height),
        width: Math.min(selected.width, maxWidth),
        height: Math.min(selected.height, maxHeight),
      }
      setCrop(normalized)
      drawPreview()
    }
  }

  function handlePointerUp(event: PointerEvent<HTMLCanvasElement>) {
    pointerStart.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  function clearEditedCopy() {
    onEdited(null)
    setSavedEditKey('')
  }

  function handleMetadataLoaded() {
    const video = videoRef.current
    if (!video || video.videoWidth < 2 || video.videoHeight < 2) {
      setError('This video has no usable image dimensions.')
      return
    }
    const nextDimensions = {
      width: video.videoWidth,
      height: video.videoHeight,
    }
    const nextDuration = video.duration
    if (!Number.isFinite(nextDuration) || nextDuration <= 0) {
      setError('The video duration could not be read.')
      return
    }
    setDimensions(nextDimensions)
    setDuration(nextDuration)
    setTrimStart(0)
    setTrimEnd(nextDuration)
    setPlayhead(0)
    setCrop({
      x: 0,
      y: 0,
      width: nextDimensions.width,
      height: nextDimensions.height,
    })
    setError('')
  }

  function handleVideoError() {
    setError('This browser could not preview this video format. The original can still be uploaded.')
  }

  function togglePlayback() {
    const video = videoRef.current
    if (!video || processing) return
    if (video.paused) {
      void video.play().catch(() => {
        setError('The browser could not play this video preview.')
      })
    } else {
      video.pause()
    }
  }

  function setTrimPoint(which: 'start' | 'end', value: number) {
    if (!Number.isFinite(value)) return
    clearEditedCopy()
    if (which === 'start') {
      setTrimStart(clamp(value, 0, duration))
    } else {
      setTrimEnd(clamp(value, 0, duration))
    }
  }

  function seekPreview(value: number) {
    const video = videoRef.current
    if (!video || !Number.isFinite(value)) return
    video.currentTime = clamp(value, 0, duration)
    setPlayhead(video.currentTime)
  }

  function getAudioTracks(video: HTMLVideoElement): {
    tracks: MediaStreamTrack[]
    release: () => void
  } {
    const videoWithCapture = video as HTMLVideoElement & {
      captureStream?: () => MediaStream
    }
    const captureStream = videoWithCapture.captureStream?.()
    const capturedAudioTracks = captureStream?.getAudioTracks() ?? []
    if (captureStream && capturedAudioTracks.length > 0) {
      return {
        tracks: capturedAudioTracks,
        release: () => captureStream.getTracks().forEach((track) => track.stop()),
      }
    }
    captureStream?.getTracks().forEach((track) => track.stop())

    if (typeof window.AudioContext !== 'function') {
      throw new Error('This browser cannot preserve audio while editing videos.')
    }
    if (!audioGraph.current) {
      const context = new window.AudioContext()
      const source = context.createMediaElementSource(video)
      source.connect(context.destination)
      audioGraph.current = { context, source }
    }
    const destination = audioGraph.current.context.createMediaStreamDestination()
    audioGraph.current.source.connect(destination)
    return {
      tracks: destination.stream.getAudioTracks(),
      release: () => {
        audioGraph.current?.source.disconnect(destination)
        destination.stream.getTracks().forEach((track) => track.stop())
      },
    }
  }

  async function createEditedCopy() {
    const video = videoRef.current
    if (!video || !trimIsValid || !hasChanges) return
    setProcessing(true)
    onProcessingChange(true)
    setProcessingProgress(0)
    setError('')
    setStatus('Preparing the edited copy…')

    let recorder: MediaRecorder | null = null
    let recordingStream: MediaStream | null = null
    let canvasStream: MediaStream | null = null
    let releaseAudio = () => {}
    let recordingFinished: Promise<void> | null = null
    let recordingStarted = false

    try {
      if (typeof MediaRecorder === 'undefined') {
        throw new Error('This browser does not support creating edited video copies.')
      }
      const dimensionsNow = {
        width: video.videoWidth,
        height: video.videoHeight,
      }
      const cropNow = evenCrop(selectedCrop, dimensionsNow)
      const outputCanvas = document.createElement('canvas')
      outputCanvas.width = cropNow.width
      outputCanvas.height = cropNow.height
      const outputContext = outputCanvas.getContext('2d', { alpha: false })
      if (!outputContext || typeof outputCanvas.captureStream !== 'function') {
        throw new Error('This browser does not support video crop recording.')
      }

      const mimeType = MIME_TYPES.find((type) =>
        MediaRecorder.isTypeSupported(type),
      )
      if (!mimeType) {
        throw new Error('This browser does not support a video format for edited copies.')
      }

      setStatus('Preparing the video and audio streams…')
      await waitForSeek(video, trimStart)
      const audio = getAudioTracks(video)
      releaseAudio = audio.release
      canvasStream = outputCanvas.captureStream(30)
      recordingStream = new MediaStream([
        ...canvasStream.getVideoTracks(),
        ...audio.tracks,
      ])
      const videoBitrate = Math.min(
        5_000_000,
        Math.max(1_500_000, cropNow.width * cropNow.height * 1.5),
      )
      recorder = new MediaRecorder(recordingStream, {
        mimeType,
        videoBitsPerSecond: videoBitrate,
        audioBitsPerSecond: 128_000,
      })

      const chunks: Blob[] = []
      recordingFinished = new Promise((resolve, reject) => {
        if (!recorder) {
          reject(new Error('The video recorder could not be started.'))
          return
        }
        recorder.addEventListener('dataavailable', (event) => {
          if (event.data.size > 0) chunks.push(event.data)
        })
        recorder.addEventListener('stop', () => resolve(), { once: true })
        recorder.addEventListener(
          'error',
          () => reject(new Error('The browser failed while encoding the edited video.')),
          { once: true },
        )
      })
      void recordingFinished.catch(() => {})

      const drawOutputFrame = () => {
        outputContext.drawImage(
          video,
          cropNow.x,
          cropNow.y,
          cropNow.width,
          cropNow.height,
          0,
          0,
          outputCanvas.width,
          outputCanvas.height,
        )
      }
      drawOutputFrame()
      recorder.start(250)
      recordingStarted = true
      await audioGraph.current?.context.resume()
      await video.play()
      setStatus('Recording the edited clip in your browser…')

      let lastProgressUpdate = 0
      while (video.currentTime < trimEnd && !video.ended) {
        if (video.paused) {
          throw new Error('Video playback stopped before editing finished. Try again.')
        }
        drawOutputFrame()
        const now = Date.now()
        if (now - lastProgressUpdate >= 250) {
          setProcessingProgress(
            clamp(
              Math.round(((video.currentTime - trimStart) / (trimEnd - trimStart)) * 100),
              0,
              99,
            ),
          )
          lastProgressUpdate = now
        }
        await new Promise<void>((resolve) => {
          animationFrame.current = window.requestAnimationFrame(() => resolve())
        })
      }
      video.pause()
      drawOutputFrame()
      if (recorder.state !== 'inactive') recorder.stop()
      await recordingFinished

      const outputMimeType = recorder.mimeType.split(';')[0] || 'video/webm'
      const outputBlob = new Blob(chunks, { type: outputMimeType })
      if (outputBlob.size === 0) {
        throw new Error('The browser produced an empty edited video.')
      }
      if (outputBlob.size > maxFileSizeBytes) {
        throw new Error('The edited copy exceeds the 50 MB upload limit. Trim a shorter clip and try again.')
      }
      const extension = outputMimeType === 'video/mp4' ? 'mp4' : 'webm'
      const baseName = file.name.replace(/\.[^.]+$/, '')
      const edited = new File(
        [outputBlob],
        `${baseName}-edited.${extension}`,
        { type: outputMimeType, lastModified: Date.now() },
      )
      onEdited(edited)
      setSavedEditKey(editKey)
      setProcessingProgress(100)
      setStatus(`Edited copy ready: ${edited.name} (${(edited.size / (1024 * 1024)).toFixed(1)} MB). The original will also be uploaded.`)
    } catch (caught) {
      if (recorder && recorder.state !== 'inactive') {
        recorder.stop()
      }
      if (recordingStarted) {
        await recordingFinished?.catch(() => {})
      }
      const message = caught instanceof Error
        ? caught.message
        : 'Could not create an edited video copy.'
      setError(message)
      setStatus('')
    } finally {
      if (animationFrame.current !== null) {
        window.cancelAnimationFrame(animationFrame.current)
        animationFrame.current = null
      }
      video.pause()
      if (Number.isFinite(trimStart)) {
        video.currentTime = clamp(trimStart, 0, duration)
      }
      canvasStream?.getTracks().forEach((track) => track.stop())
      recordingStream?.getAudioTracks().forEach((track) => track.stop())
      releaseAudio()
      setPlayhead(video.currentTime)
      setProcessing(false)
      onProcessingChange(false)
      drawPreview()
    }
  }

  return (
    <section className="video-upload-editor" aria-label={`Edit ${file.name}`}>
      <div className="video-editor-heading">
        <div>
          <strong>{file.name}</strong>
          <p>Trim the clip and drag on the preview to select a crop. The original stays unchanged.</p>
        </div>
        <span className="video-editor-resolution">
          {dimensions.width > 0 ? `${dimensions.width} × ${dimensions.height}` : 'Loading preview…'}
        </span>
      </div>

      <video
        aria-hidden="true"
        className="video-editor-source"
        onError={handleVideoError}
        onLoadedMetadata={handleMetadataLoaded}
        onPause={() => setPlaying(false)}
        onPlay={() => setPlaying(true)}
        onTimeUpdate={() => {
          const video = videoRef.current
          if (!video) return
          setPlayhead(video.currentTime)
          drawPreview()
        }}
        onSeeked={drawPreview}
        playsInline
        preload="metadata"
        ref={videoRef}
        tabIndex={-1}
      />

      {dimensions.width > 0 && (
        <>
          <div className="video-editor-preview-frame">
            <canvas
              aria-describedby={`video-editor-help-${editorId}`}
              aria-label={`Crop preview for ${file.name}. Use the crop fields below for precise adjustment.`}
              className="video-editor-preview"
              onPointerCancel={handlePointerUp}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              ref={canvasRef}
              role="img"
            >
              Video crop preview
            </canvas>
          </div>

          <div className="video-editor-controls">
            <button
              className="secondary-button compact-button"
              disabled={disabled || processing || duration <= 0}
              onClick={togglePlayback}
              type="button"
            >
              {playing ? 'Pause preview' : 'Play preview'}
            </button>
            <label className="video-editor-seek" htmlFor={`video-seek-${editorId}`}>
              <span className="visually-hidden">Preview position</span>
              <input
                disabled={processing || duration <= 0}
                id={`video-seek-${editorId}`}
                max={duration}
                min={0}
                onChange={(event) => seekPreview(Number(event.target.value))}
                step={0.1}
                type="range"
                value={clamp(playhead, 0, duration)}
              />
            </label>
            <span className="video-editor-time">
              {formatTime(playhead)} / {formatTime(duration)}
            </span>
          </div>

          <div className="video-editor-fields">
            <label className="form-field" htmlFor={`video-trim-start-${editorId}`}>
              <span>Trim start (seconds)</span>
              <input
                disabled={disabled || processing}
                id={`video-trim-start-${editorId}`}
                max={duration}
                min={0}
                onChange={(event) => setTrimPoint('start', Number(event.target.value))}
                step={0.1}
                type="number"
                value={trimStart}
              />
            </label>
            <label className="form-field" htmlFor={`video-trim-end-${editorId}`}>
              <span>Trim end (seconds)</span>
              <input
                disabled={disabled || processing}
                id={`video-trim-end-${editorId}`}
                max={duration}
                min={0}
                onChange={(event) => setTrimPoint('end', Number(event.target.value))}
                step={0.1}
                type="number"
                value={trimEnd}
              />
            </label>
          </div>

          <fieldset className="video-editor-crop-fields">
            <legend>Crop area (pixels)</legend>
            <p id={`video-editor-help-${editorId}`}>
              Drag on the preview to draw a crop area, or adjust its bounds below.
            </p>
            <div className="video-editor-fields">
              {([
                ['x', 'Left'],
                ['y', 'Top'],
                ['width', 'Width'],
                ['height', 'Height'],
              ] as const).map(([field, label]) => (
                <label className="form-field" key={field}>
                  <span>{label}</span>
                  <input
                    disabled={disabled || processing}
                    max={field === 'x' || field === 'width' ? dimensions.width : dimensions.height}
                    min={field === 'x' || field === 'y' ? 0 : 2}
                    onChange={(event) => updateCropField(field, Number(event.target.value))}
                    step={1}
                    type="number"
                    value={selectedCrop[field]}
                  />
                </label>
              ))}
            </div>
            <button
              className="text-button"
              disabled={
                disabled ||
                processing ||
                (selectedCrop.x === 0 &&
                  selectedCrop.y === 0 &&
                  selectedCrop.width === dimensions.width &&
                  selectedCrop.height === dimensions.height)
              }
              onClick={() => updateCrop({
                x: 0,
                y: 0,
                width: dimensions.width,
                height: dimensions.height,
              })}
              type="button"
            >
              Reset crop
            </button>
          </fieldset>

          {processing && (
            <div className="video-editor-processing" role="status">
              <span>{status} {processingProgress}%</span>
              <progress max={100} value={processingProgress} />
              <small>Editing runs in real time in this browser.</small>
            </div>
          )}
          {status && !processing && (
            <p className="video-editor-status" role="status">{status}</p>
          )}
          {error && <p className="video-editor-error" role="alert">{error}</p>}
          {editedFile && (
            <div className="video-editor-output">
              <strong>Edited copy preview</strong>
              <LocalVideoPreview file={editedFile} />
            </div>
          )}
          <button
            className="secondary-button compact-button"
            disabled={
              disabled ||
              processing ||
              !trimIsValid ||
              !hasChanges ||
              copyIsCurrent
            }
            onClick={() => void createEditedCopy()}
            type="button"
          >
            {processing
              ? `Creating edited copy… ${processingProgress}%`
              : copyIsCurrent
                ? 'Edited copy ready'
                : editedFile
                  ? 'Update edited copy'
                  : 'Create edited copy'}
          </button>
          {!trimIsValid && (
            <p className="video-editor-error" role="alert">
              Choose a trim end at least 0.1 seconds after the trim start.
            </p>
          )}
          {!hasChanges && !editedFile && (
            <p className="video-editor-hint">
              Change the trim or crop to create an edited copy. The original will be uploaded either way.
            </p>
          )}
        </>
      )}
    </section>
  )
}
