import React, { useState, useEffect, useRef } from 'react';
import { Camera, Video, X, RotateCcw, Send, Square, Loader2, Play, Pause } from 'lucide-react';

interface CameraModalProps {
  isOpen: boolean;
  initialMode: 'photo' | 'video';
  onClose: () => void;
  onSend: (base64Data: string) => void;
}

export const CameraModal: React.FC<CameraModalProps> = ({
  isOpen,
  initialMode,
  onClose,
  onSend,
}) => {
  const [mode, setMode] = useState<'photo' | 'video'>(initialMode);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isInitializing, setIsInitializing] = useState(false);

  // Capture previews
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [capturedVideoBlob, setCapturedVideoBlob] = useState<Blob | null>(null);
  const [capturedVideoUrl, setCapturedVideoUrl] = useState<string | null>(null);

  // Video recording details
  const [isRecording, setIsRecording] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const videoChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      initCamera(initialMode);
    }
    return () => {
      stopCamera();
      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current);
      }
    };
  }, [isOpen, initialMode]);

  // Bind live camera stream to video element when it becomes available in the DOM
  useEffect(() => {
    if (videoRef.current && stream && !capturedImage && !capturedVideoUrl) {
      videoRef.current.srcObject = stream;
      videoRef.current.play().catch(err => {
        console.warn("Video auto-play failed. This might trigger if another tab holds the camera.", err);
      });
    }
  }, [stream, isInitializing, capturedImage, capturedVideoUrl]);

  const initCamera = async (currentMode: 'photo' | 'video') => {
    setIsInitializing(true);
    setError(null);
    setCapturedImage(null);
    setCapturedVideoBlob(null);
    if (capturedVideoUrl) {
      URL.revokeObjectURL(capturedVideoUrl);
      setCapturedVideoUrl(null);
    }

    try {
      // Release any existing tracks
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(t => t.stop());
      }

      const constraints = {
        video: { facingMode: 'user', width: { ideal: 800 }, height: { ideal: 600 } },
        audio: currentMode === 'video' ? true : false,
      };

      const mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = mediaStream;
      setStream(mediaStream);
    } catch (err: any) {
      console.error("Camera connection failed:", err);
      setError("Unable to access your camera/microphone. Please check browser permissions and make sure you aren't already using it in another tab.");
    } finally {
      setIsInitializing(false);
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    setStream(null);
  };

  const switchMode = (newMode: 'photo' | 'video') => {
    if (isRecording) {
      stopVideoRecording();
    }
    setMode(newMode);
    initCamera(newMode);
  };

  const takePhoto = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 800;
    canvas.height = video.videoHeight || 600;
    const ctx = canvas.getContext('2d');
    
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      
      // Compress the image to keep size low for firestore
      const maxDim = 800;
      let w = canvas.width;
      let h = canvas.height;
      if (w > maxDim || h > maxDim) {
        if (w > h) {
          h = Math.round((h * maxDim) / w);
          w = maxDim;
        } else {
          w = Math.round((w * maxDim) / h);
          h = maxDim;
        }
      }
      
      const compCanvas = document.createElement('canvas');
      compCanvas.width = w;
      compCanvas.height = h;
      const compCtx = compCanvas.getContext('2d');
      if (compCtx) {
        compCtx.drawImage(canvas, 0, 0, w, h);
        const dataUrl = compCanvas.toDataURL('image/jpeg', 0.65);
        setCapturedImage(dataUrl);
        stopCamera();
      }
    }
  };

  const startVideoRecording = () => {
    if (!stream) return;
    videoChunksRef.current = [];
    
    try {
      let options = { mimeType: 'video/webm;codecs=vp8,opus' };
      if (!MediaRecorder.isTypeSupported(options.mimeType)) {
        options = { mimeType: 'video/webm' };
        if (!MediaRecorder.isTypeSupported(options.mimeType)) {
          options = { mimeType: 'video/mp4' };
        }
      }
      
      const mediaRecorder = new MediaRecorder(stream, options);
      mediaRecorderRef.current = mediaRecorder;
      
      mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          videoChunksRef.current.push(e.data);
        }
      };
      
      mediaRecorder.onstop = () => {
        const videoBlob = new Blob(videoChunksRef.current, { type: mediaRecorder.mimeType || 'video/webm' });
        
        // Ensure within Firestore's document limit (base64 adds ~33% overhead, stay well under 700KB)
        if (videoBlob.size > 700000) {
          alert("The recorded video is too large. Let's record a shorter one (under 10 seconds).");
          setMode('video');
          initCamera('video');
          return;
        }
        
        setCapturedVideoBlob(videoBlob);
        const url = URL.createObjectURL(videoBlob);
        setCapturedVideoUrl(url);
        stopCamera();
      };
      
      mediaRecorder.start(200); // chunk slice
      setIsRecording(true);
      setRecordingDuration(0);
      
      recordingTimerRef.current = setInterval(() => {
        setRecordingDuration(prev => {
          if (prev >= 12) { // Auto stop at 12 seconds to safeguard document weight
            stopVideoRecording();
            return prev;
          }
          return prev + 1;
        });
      }, 1000);
      
    } catch (e) {
      console.error("Failed to start MediaRecorder:", e);
      setError("Failed to initialize video recording logic.");
    }
  };

  const stopVideoRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current);
      }
    }
  };

  const blobToBase64 = (blob: Blob): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        resolve(reader.result as string);
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  };

  const handleSend = async () => {
    try {
      if (mode === 'photo' && capturedImage) {
        onSend(capturedImage);
        onClose();
      } else if (mode === 'video' && capturedVideoBlob) {
        const base64 = await blobToBase64(capturedVideoBlob);
        onSend(base64);
        onClose();
      }
    } catch (err) {
      console.error("Failed to send capture file:", err);
      alert("Error preparing file to send.");
    }
  };

  const handleRetake = () => {
    setCapturedImage(null);
    setCapturedVideoBlob(null);
    if (capturedVideoUrl) {
      URL.revokeObjectURL(capturedVideoUrl);
      setCapturedVideoUrl(null);
    }
    initCamera(mode);
  };

  const handleClose = () => {
    stopCamera();
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
    }
    onClose();
  };

  if (!isOpen) return null;

  const isPreviewState = capturedImage || capturedVideoUrl;

  return (
    <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-3 z-50 animate-in fade-in duration-250">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-sm h-[480px] max-h-[85vh] shadow-2xl overflow-hidden flex flex-col relative">
        
        {/* Modal Header */}
        <div className="absolute top-0 inset-x-0 h-16 bg-gradient-to-b from-slate-950/80 to-transparent flex items-center justify-between px-4 z-30">
          <div className="flex items-center gap-1.5 text-white bg-slate-950/55 px-3 py-1.5 rounded-full backdrop-blur-sm">
            {mode === 'photo' ? (
              <Camera className="w-4 h-4 text-emerald-400" />
            ) : (
              <Video className="w-4 h-4 text-purple-400" />
            )}
            <span className="text-[10px] uppercase font-bold tracking-wider">
              {isPreviewState ? "Preview" : isRecording ? "Recording" : `${mode} mode`}
            </span>
          </div>

          <button 
            type="button"
            onClick={handleClose}
            className="p-1 px-3 py-1.5 text-slate-300 hover:text-white bg-slate-950/55 rounded-full hover:bg-slate-950/85 backdrop-blur-sm transition-all text-xs font-bold"
          >
            Cancel
          </button>
        </div>

        {/* Central Viewfinder viewport */}
        <div className="flex-1 bg-black flex items-center justify-center relative overflow-hidden">
          {error ? (
            <div className="p-6 text-center text-rose-400 max-w-sm">
              <p className="text-sm font-semibold leading-relaxed mb-4">{error}</p>
              <button 
                onClick={() => initCamera(mode)}
                className="px-4 py-2 bg-slate-800 text-white rounded-full text-xs font-bold hover:bg-slate-700 transition"
              >
                Retry Camera Access
              </button>
            </div>
          ) : isInitializing ? (
            <div className="flex flex-col items-center justify-center space-y-3">
              <Loader2 className="w-8 h-8 animate-spin text-indigo-400" />
              <p className="text-slate-400 text-xs font-semibold">Connecting to camera module...</p>
            </div>
          ) : (
            <div className="w-full h-full relative">
              {/* Captured Image Preview */}
              {capturedImage && (
                <img 
                  src={capturedImage} 
                  alt="Captured Preview" 
                  className="w-full h-full object-cover transition-all"
                />
              )}

              {/* Captured Video Playback View */}
              {capturedVideoUrl && (
                <video 
                  src={capturedVideoUrl} 
                  controls 
                  autoPlay 
                  loop
                  playsInline
                  className="w-full h-full object-cover"
                />
              )}

              {/* Live Streaming Viewfinder (hidden when previewing) */}
              {!isPreviewState && (
                <video 
                  ref={videoRef} 
                  autoPlay 
                  playsInline 
                  muted 
                  className="w-full h-full object-cover transform -scale-x-100"
                />
              )}

              {/* Recording Overlay Indicator */}
              {isRecording && (
                <div className="absolute top-20 right-4 bg-red-600/90 text-white px-3 py-1 rounded-full flex items-center gap-1.5 animate-pulse text-xs font-bold font-mono">
                  <div className="w-1.5 h-1.5 bg-white rounded-full"></div>
                  {recordingDuration}s / 12s
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Controls Bar */}
        <div className="bg-slate-950 p-3 shrink-0 flex flex-col justify-end gap-2 z-20">
          
          {/* Mode Slider Button Group (Only when not previewing and not currently recording) */}
          {!isPreviewState && !isRecording && !error && (
            <div className="flex justify-center space-x-2">
              <button 
                type="button"
                onClick={() => switchMode('photo')}
                className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all ${mode === 'photo' ? 'bg-white text-black scale-105' : 'text-slate-400 hover:text-white'}`}
              >
                Photo
              </button>
              <button 
                type="button"
                onClick={() => switchMode('video')}
                className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all ${mode === 'video' ? 'bg-white text-black scale-105' : 'text-slate-400 hover:text-white'}`}
              >
                Video
              </button>
            </div>
          )}

          {/* Core Shutter/Action operations bar */}
          <div className="flex items-center justify-between w-full max-w-sm mx-auto">
            
            {/* Left Button item: Discard/Retake or general space */}
            <div className="w-16 flex justify-start">
              {isPreviewState ? (
                <button 
                  type="button"
                  onClick={handleRetake} 
                  className="w-10 h-10 rounded-full bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 flex items-center justify-center transition-all"
                  title="Retake capture"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              ) : null}
            </div>

            {/* Central Button item: Capture Shutter / Recording Stop */}
            <div className="flex justify-center">
              {!isPreviewState && !error && !isInitializing && (
                mode === 'photo' ? (
                  /* Photo Shutter style */
                  <button 
                    type="button"
                    onClick={takePhoto}
                    className="w-16 h-16 rounded-full border-4 border-white flex items-center justify-center bg-transparent active:scale-95 transition-all outline-none"
                    title="Take Photo"
                  >
                    <div className="w-12 h-12 rounded-full bg-white"></div>
                  </button>
                ) : (
                  /* Video Record Button toggle */
                  isRecording ? (
                    <button 
                      type="button"
                      onClick={stopVideoRecording}
                      className="w-16 h-16 rounded-full border-4 border-white flex items-center justify-center bg-transparent active:scale-95 transition-all outline-none animate-pulse"
                      title="Stop Recording"
                    >
                      <div className="w-6 h-6 rounded-md bg-red-600"></div>
                    </button>
                  ) : (
                    <button 
                      type="button"
                      onClick={startVideoRecording}
                      className="w-16 h-16 rounded-full border-4 border-white flex items-center justify-center bg-transparent active:scale-95 transition-all outline-none"
                      title="Start Recording"
                    >
                      <div className="w-12 h-12 rounded-full bg-red-600"></div>
                    </button>
                  )
                )
              )}
            </div>

            {/* Right Button item: Send preview */}
            <div className="w-16 flex justify-end">
              {isPreviewState ? (
                <button 
                  type="button"
                  onClick={handleSend} 
                  className="w-12 h-12 rounded-full bg-green-600 hover:bg-green-700 text-white flex items-center justify-center transition-all"
                  title="Send to chat"
                >
                  <Send className="w-[18px] h-[18px] ml-0.5" />
                </button>
              ) : null}
            </div>

          </div>

          {!isPreviewState && mode === 'video' && !error && !isRecording && (
            <span className="text-[10px] text-slate-500 font-bold text-center block tracking-wide">
              Max 12 seconds per video for fast sending
            </span>
          )}

        </div>

      </div>
    </div>
  );
};
