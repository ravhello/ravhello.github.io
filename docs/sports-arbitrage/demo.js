(() => {
  "use strict";

  const demo = document.querySelector("[data-arb-demo]");
  if (!demo) return;

  const steps = [...demo.querySelectorAll("[data-arb-step]")];
  const scenes = [...demo.querySelectorAll("[data-arb-scene]")];
  const playButton = demo.querySelector("[data-arb-play]");
  const playLabel = playButton.querySelector("[data-arb-play-text]");
  const previous = demo.querySelector("[data-arb-prev]");
  const next = demo.querySelector("[data-arb-next]");
  const progress = demo.querySelector("[data-arb-progress]");
  const announcement = demo.querySelector("[data-arb-announcement]");
  const winnerButtons = [...demo.querySelectorAll("[data-arb-winner]")];
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  const durations = [5200, 6400, 5400, 5000];
  const sceneStarts = [0];
  for (const duration of durations) sceneStarts.push(sceneStarts.at(-1) + duration);
  const totalDuration = sceneStarts.at(-1);
  const lastStep = durations.length - 1;

  let current = 0;
  let playing = false;
  let complete = false;
  let elapsed = 0;
  let previousFrame = null;
  let frameId = 0;
  let observer;

  function updateProgress() {
    const fraction = Math.min(1, (sceneStarts[current] + elapsed) / totalDuration);
    progress.max = 1;
    progress.value = fraction;
    progress.style.setProperty("--arb-progress", String(fraction));
  }

  function updatePlayback() {
    demo.dataset.playing = String(playing);
    playLabel.textContent = playing ? "Pause" : complete ? "Replay" : elapsed > 0 ? "Resume" : "Play demo";
  }

  function chooseWinner(winner, speak = false) {
    demo.dataset.winner = winner;
    for (const button of winnerButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.arbWinner === winner));
    }
    if (speak) {
      announcement.textContent = "The winning side returns 105 units. The example gain is 5 units.";
    }
  }

  function showStep(index, speak = false) {
    current = index;
    demo.dataset.step = String(index);
    for (const scene of scenes) {
      const active = Number(scene.dataset.arbScene) === index;
      scene.hidden = !active;
      scene.inert = !active;
    }

    for (const step of steps) {
      if (Number(step.dataset.arbStep) === index) {
        step.setAttribute("aria-current", "step");
        if (speak) announcement.textContent = step.getAttribute("aria-label") || step.textContent.trim();
      } else {
        step.removeAttribute("aria-current");
      }
    }

    previous.setAttribute("aria-disabled", String(index === 0));
    next.setAttribute("aria-disabled", String(index === lastStep));
    updateProgress();
  }

  function pause() {
    playing = false;
    previousFrame = null;
    cancelAnimationFrame(frameId);
    updatePlayback();
  }

  function advance(timestamp) {
    if (previousFrame !== null) elapsed += timestamp - previousFrame;
    previousFrame = timestamp;

    if (elapsed >= durations[current]) {
      if (current === lastStep) {
        elapsed = durations[lastStep];
        complete = true;
        updateProgress();
        pause();
        return;
      }

      elapsed = 0;
      showStep(current + 1);
    }

    updateProgress();
    frameId = requestAnimationFrame(advance);
  }

  function stopAutoplay() {
    observer?.disconnect();
    observer = null;
  }

  function play() {
    if (playing) return;
    stopAutoplay();
    if (complete) {
      elapsed = 0;
      complete = false;
      chooseWinner("both");
      showStep(0);
    }

    previousFrame = null;
    playing = true;
    updatePlayback();
    frameId = requestAnimationFrame(advance);
  }

  function moveTo(index) {
    if (index < 0 || index > lastStep) return;
    stopAutoplay();
    pause();
    complete = index === lastStep;
    elapsed = complete ? durations[lastStep] : 0;
    showStep(index, true);
    updatePlayback();
  }

  playButton.addEventListener("click", () => {
    if (playing) pause();
    else play();
  });
  previous.addEventListener("click", () => moveTo(current - 1));
  next.addEventListener("click", () => moveTo(current + 1));

  for (const step of steps) {
    step.addEventListener("click", () => moveTo(Number(step.dataset.arbStep)));
  }

  for (const button of winnerButtons) {
    button.addEventListener("click", () => chooseWinner(button.dataset.arbWinner, true));
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && playing) pause();
  });
  reducedMotion.addEventListener("change", (event) => {
    if (event.matches) {
      stopAutoplay();
      if (playing) pause();
    }
  });

  showStep(0);
  chooseWinner("both");
  updatePlayback();
  demo.dataset.enhanced = "true";
  for (const controls of demo.querySelectorAll("[data-arb-controls]")) controls.hidden = false;

  if (!reducedMotion.matches && "IntersectionObserver" in window) {
    observer = new IntersectionObserver(([entry]) => {
      if (observer && entry.isIntersecting && entry.intersectionRatio >= 0.35) play();
    }, { threshold: 0.35 });
    observer.observe(demo);
  }
})();
