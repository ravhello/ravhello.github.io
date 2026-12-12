(() => {
  "use strict";

  const defaultDurations = [3600, 5200, 7900];
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  function expose(element, key, visible) {
    const value = String(visible);
    if (element.dataset[key] === value) return;
    element.dataset[key] = value;
    element.inert = !visible;
    if (visible) element.removeAttribute("aria-hidden");
    else element.setAttribute("aria-hidden", "true");
  }

  for (const root of document.querySelectorAll("[data-ops-demo]")) {
    const controls = root.querySelector("[data-ops-controls]");
    const playButton = root.querySelector("[data-ops-play]");
    const playLabel = playButton?.querySelector("[data-ops-play-label]");
    const announcement = root.querySelector("[data-ops-announce]");
    const steps = [...root.querySelectorAll("[data-ops-step]")];
    const labels = Object.fromEntries([...root.querySelectorAll("[data-ops-labels] [data-ops-label]")]
      .map((label) => [label.dataset.opsLabel, label.textContent.trim()]));
    const regions = [...root.querySelectorAll("[data-ops-range]")].map((element) => {
      const [first, last] = element.dataset.opsRange.split(":").map(Number);
      return { element, first, last };
    });

    const configuredDurations = root.dataset.opsDurations?.split(",").map(Number);
    const durations = configuredDurations?.length === steps.length &&
      configuredDurations.every((duration) => Number.isSafeInteger(duration) && duration > 0) ?
      configuredDurations : defaultDurations;

    if (!controls || !playLabel || !announcement || !regions.length || !steps.length ||
        steps.length !== durations.length ||
        steps.some((button, index) => Number(button.dataset.opsStep) !== index) ||
        !labels.play || !labels.pause || !labels.replay) continue;
    const finalStage = durations.length - 1;
    const starts = durations.map((_, index) => durations.slice(0, index).reduce((sum, duration) => sum + duration, 0));
    const replayDuration = starts.at(-1) + durations.at(-1);
    const titles = steps.map((button, index) =>
      root.querySelector(`.ops-caption[data-ops-range="${index}:${index}"] h5`)?.textContent.trim() ||
      button.textContent.trim()
    );

    const cues = [...root.querySelectorAll("[data-ops-cue], [data-ops-until]")].flatMap((element) => {
      const inverted = element.dataset.opsUntil !== undefined;
      const [stage, onset] = (element.dataset.opsUntil ?? element.dataset.opsCue).split(":").map(Number);
      if (!Number.isInteger(stage) || stage < 0 || stage > finalStage ||
          !Number.isFinite(onset) || onset < 0 || onset > durations[stage]) return [];
      return [{ element, stage, onset, inverted }];
    });
    const previewEnds = durations.map((_, index) =>
      Math.max(0, ...cues.filter((cue) => cue.stage === index).map(({ onset }) => onset)));

    let stage = 0;
    let elapsed = 0;
    let startedAt = 0;
    let frame;
    let mode = "idle";
    let allowAutoplay = true;
    let complete = false;
    let transport;

    function updateButton() {
      const playing = mode !== "idle";
      root.dataset.opsPlaying = String(playing);
      playLabel.textContent = labels[playing ? "pause" : complete ? "replay" : "play"];
      playButton.hidden = Boolean(transport) || reducedMotion.matches;
      updateTransport();
    }

    function updateTransport() {
      transport?.update(starts[stage] + elapsed, replayDuration, mode !== "idle");
    }

    function revealCues() {
      for (const cue of cues) {
        const reached = stage > cue.stage || (stage === cue.stage && elapsed >= cue.onset);
        expose(cue.element, "opsReady", reached !== cue.inverted);
      }
    }

    function showStage(index, offset, speak = false) {
      stage = index;
      elapsed = offset;
      root.dataset.opsStage = String(index);
      for (const { element, first, last } of regions) {
        expose(element, "opsVisible", index >= first && index <= last);
      }
      steps.forEach((button, position) => {
        if (position === index) button.setAttribute("aria-current", "step");
        else button.removeAttribute("aria-current");
      });
      if (speak) announcement.textContent = titles[index];
      revealCues();
      updateButton();
    }

    function endTime() {
      return mode === "preview" ? previewEnds[stage] : durations[stage];
    }

    function pause() {
      if (mode === "idle") return;
      window.cancelAnimationFrame(frame);
      elapsed = complete ? durations[stage] : Math.min(endTime(), window.performance.now() - startedAt);
      mode = "idle";
      revealCues();
      updateButton();
    }

    function advance(now) {
      if (mode === "idle") return;
      const stopAt = endTime();
      elapsed = Math.min(stopAt, now - startedAt);
      revealCues();

      if (elapsed < stopAt) {
        updateTransport();
      } else if (mode === "preview" || stage === finalStage) {
        complete = stage === finalStage;
        pause();
        return;
      } else {
        showStage(stage + 1, 0, true);
        startedAt = now;
      }
      frame = window.requestAnimationFrame(advance);
    }

    function start(nextMode) {
      mode = nextMode;
      startedAt = window.performance.now() - elapsed;
      updateButton();
      frame = window.requestAnimationFrame(advance);
    }

    function play(nextMode) {
      if (mode !== "idle") return;
      if (complete) {
        complete = false;
        showStage(0, 0, true);
      }
      start(nextMode);
    }

    function seek(time) {
      allowAutoplay = false;
      const bounded = Math.min(replayDuration, Math.max(0, time));
      const index = starts.findLastIndex((start) => start <= bounded);
      complete = bounded === replayDuration;
      showStage(index, bounded - starts[index]);
      startedAt = window.performance.now() - elapsed;
    }

    showStage(0, reducedMotion.matches ? durations[0] : 0);
    controls.hidden = false;
    transport = window.createProjectTimeline?.({
      root,
      after: regions.findLast(({ element }) => element.parentElement === root)?.element ?? controls,
      duration: replayDuration,
      isPlaying: () => mode !== "idle",
      pause: () => {
        allowAutoplay = false;
        pause();
      },
      play: () => {
        allowAutoplay = false;
        play("manual");
      },
      seek,
    });
    if (transport) updateButton();

    steps.forEach((button, index) => {
      button.addEventListener("click", () => {
        if (transport) {
          transport.jumpTo(starts[index]);
          announcement.textContent = titles[index];
          return;
        }
        allowAutoplay = false;
        pause();
        const preview = !reducedMotion.matches && previewEnds[index] > 0;
        complete = index === finalStage && !preview;
        showStage(index, reducedMotion.matches ? durations[index] : 0, true);
        if (preview) start("preview");
      });
    });

    playButton.addEventListener("click", () => {
      allowAutoplay = false;
      if (mode === "idle") play("manual");
      else pause();
    });

    reducedMotion.addEventListener?.("change", () => {
      if (reducedMotion.matches) {
        pause();
        elapsed = durations[stage];
        complete = stage === finalStage;
        revealCues();
      }
      updateButton();
    });

    window.observeProjectPlayback?.(root, () => {
      if (allowAutoplay && !complete) play("auto");
    }, (reason) => {
      const interruptedAutoplay = mode === "auto";
      pause();
      if (interruptedAutoplay && !complete && reason !== "reduced-motion") showStage(0, 0);
    });
  }
})();
