export function requestCamera() {
  if (!navigator.mediaDevices?.getUserMedia)
    throw new Error('The camera needs HTTPS or localhost.');
  return navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
  });
}
export function stopCamera(stream: MediaStream | undefined) {
  stream?.getTracks().forEach((track) => track.stop());
}
export function cameraMessage(error: unknown) {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError')
      return 'Camera access is off. Allow this site to use your camera, then try again.';
    if (error.name === 'NotFoundError')
      return 'No camera was found. Connect a camera and try again.';
    if (error.name === 'NotReadableError')
      return 'The camera may be in use by another app. Close it and try again.';
  }
  return error instanceof Error ? error.message : 'Could not start the camera.';
}
