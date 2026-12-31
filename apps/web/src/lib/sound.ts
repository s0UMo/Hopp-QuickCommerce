let orderSuccessAudio: HTMLAudioElement | null = null;
let playingSuccess = false;

function getOrderSuccessAudio(): HTMLAudioElement | null {
  if (typeof window === "undefined") return null;
  if (!orderSuccessAudio) {
    orderSuccessAudio = new Audio("/sounds/order-success.mp3");
    orderSuccessAudio.preload = "auto";
  }
  return orderSuccessAudio;
}

/**
 * Preloads and silently unlocks the order-success chime during a user click
 * gesture so async payment callbacks can play it without autoplay blocking.
 */
export function primeOrderSuccessSound(): void {
  const audio = getOrderSuccessAudio();
  if (!audio) return;

  playingSuccess = false;
  audio.muted = true;
  const playPromise = audio.play();
  if (playPromise && typeof playPromise.then === "function") {
    playPromise
      .then(() => {
        if (!playingSuccess) {
          audio.pause();
          audio.currentTime = 0;
          audio.muted = false;
        }
      })
      .catch(() => {
        audio.muted = false;
      });
  } else {
    audio.muted = false;
  }
}

/**
 * Plays the order confirmation chime after an order is successfully placed.
 */
export function playOrderSuccessSound(): void {
  const audio = getOrderSuccessAudio();
  if (!audio) return;

  playingSuccess = true;
  audio.muted = false;
  audio.volume = 0.85;
  audio.currentTime = 0;
  void audio.play().catch(() => {
    // Ignore autoplay errors if browser settings disallow sound
  });
}
