(() => {
  "use strict";

  const story = document.querySelector("[data-arb-story]");
  if (!story) return;

  const steps = [...story.querySelectorAll("[data-arb-beat]")];
  const reveals = [...story.querySelectorAll("[data-arb-reveal]")].map((element) => {
    const [first, last = first] = element.dataset.arbReveal.split(":").map(Number);
    return { element, first, last };
  });
  const playButton = story.querySelector("[data-arb-play]");
  const playLabel = playButton.querySelector("[data-arb-play-text]");
  const previous = story.querySelector("[data-arb-prev]");
  const next = story.querySelector("[data-arb-next]");
  const progress = story.querySelector("[data-arb-progress]");
  const announcement = story.querySelector("[data-arb-announcement]");
  const winnerButtons = [...story.querySelectorAll("[data-arb-winner]")];
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const flightLayer = story.querySelector("[data-arb-flights]");
  const totals = new Map(
    [...story.querySelectorAll("[data-arb-total]")].map((element) => [element.dataset.arbTotal, element]),
  );
  const crew = [...story.querySelectorAll("[data-arb-crew]")];
  const launches = [850, 1550, 2250, 2950, 3650];
  const travelTime = 650;
  const flights = flightLayer ? [...story.querySelectorAll(".crew-chip[data-arb-stake]")].map((source, index) => {
    const side = source.dataset.arbSide;
    const units = Number(source.dataset.arbStake);
    const launch = launches[index];
    if (!totals.has(side) || !Number.isFinite(units) || units <= 0 || launch === undefined) return null;

    const chip = document.createElement("span");
    chip.className = `flight-chip ${side === "blue" ? "lane-a" : "lane-b"}`;
    chip.textContent = String(units);
    chip.setAttribute("aria-hidden", "true");
    chip.hidden = true;
    flightLayer.append(chip);
    return { source, side, units, launch, chip };
  }).filter(Boolean) : [];

  const durations = [5500, 6500, 10500, 6700, 7000];
  const beatStarts = [0];
  for (const duration of durations) beatStarts.push(beatStarts.at(-1) + duration);
  const totalDuration = beatStarts.at(-1);
  const lastBeat = durations.length - 1;
  const eventAt = { 2: 4650, 3: 1700 };
  const blueAcceptedAt = 2510;
  const crewExitAt = 7250;

  let beat = 0;
  let elapsed = 0;
  let playback = "idle";
  let complete = false;
  let winnerSelected = false;
  let previousFrame = null;
  let frameId = 0;
  let focusTimer = 0;

  function updateProgress() {
    const fraction = Math.min(1, (beatStarts[beat] + elapsed) / totalDuration);
    progress.value = fraction;
    progress.style.setProperty("--arb-progress", String(fraction));
  }

  function updateControls() {
    story.dataset.playing = String(playback === "play");
    story.dataset.previewing = String(playback === "preview");
    playLabel.textContent = playback === "play" ? "Pause" : complete ? "Replay" : elapsed > 0 ? "Resume" : "Play story";
  }

  function setVisible(element, visible) {
    if (element.dataset.visible === String(visible)) return;
    element.dataset.visible = String(visible);
    element.inert = !visible;
    if (visible) element.removeAttribute("aria-hidden");
    else element.setAttribute("aria-hidden", "true");
  }

  function updateEvents() {
    const placed = String(beat > 2 || (beat === 2 && elapsed >= eventAt[2]));
    const blueAccepted = String(beat > 2 || (beat === 2 && elapsed >= blueAcceptedAt));
    if (story.dataset.blueAccepted !== blueAccepted) {
      story.dataset.blueAccepted = blueAccepted;
      if (beat === 2 && blueAccepted === "true" && playback !== "idle" && placed === "false") {
        announcement.textContent = "The Blue ticket is accepted. The Orange ticket is still being filled.";
      }
    }
    if (beat === 2 && elapsed >= crewExitAt) {
      for (const element of crew) setVisible(element, false);
    }
    const closed = String(beat > 3 || (beat === 3 && elapsed >= eventAt[3]));
    if (story.dataset.placed !== placed) {
      story.dataset.placed = placed;
      if (beat === 2 && placed === "true" && playback !== "idle") {
        announcement.textContent = "Both 50-unit tickets were accepted at 2.10.";
      }
    }
    if (story.dataset.closed !== closed) {
      story.dataset.closed = closed;
      if (beat === 3 && closed === "true" && playback !== "idle") {
        announcement.textContent = "Orange odds dropped to 1.90. The original tickets are unchanged.";
      }
    }
    if (beat === lastBeat && playback === "play" && elapsed >= 3400 && !winnerSelected && story.dataset.winner === "blue") {
      chooseWinner("orange", true);
    }
  }

  function updateFlights() {
    if (!flights.length) return;

    const duringSplit = beat === 2 && !reducedMotion.matches;
    const positions = [];
    const subtotals = new Map();
    for (const flight of flights) {
      const progress = (elapsed - flight.launch) / travelTime;
      if (beat > 2 || (beat === 2 && (!duringSplit || progress >= 1))) {
        subtotals.set(flight.side, (subtotals.get(flight.side) ?? 0) + flight.units);
      }
      if (duringSplit && progress >= 0 && progress < 1) positions.push({ flight, progress });
      else if (!flight.chip.hidden) flight.chip.hidden = true;
    }

    for (const [side, total] of totals) {
      const value = String(subtotals.get(side) ?? 0);
      if (total.textContent !== value) total.textContent = value;
    }
    if (!positions.length) return;

    const bounds = flightLayer.getBoundingClientRect();
    const center = (element) => {
      const rect = element.getBoundingClientRect();
      return {
        x: rect.left + rect.width / 2 - bounds.left,
        y: rect.top + rect.height / 2 - bounds.top,
      };
    };
    const points = positions.map(({ flight, progress }) => {
      const from = center(flight.source);
      const to = center(totals.get(flight.side));
      const t = progress * progress * (3 - 2 * progress);
      const curve = Math.sin(Math.PI * progress);
      const x = from.x + (to.x - from.x) * t + curve * (flight.side === "blue" ? -12 : 12);
      const y = from.y + (to.y - from.y) * t - curve * 16;
      return { chip: flight.chip, x, y, opacity: Math.min(1, progress * 10, (1 - progress) * 8) };
    });

    for (const { chip, x, y, opacity } of points) {
      const left = Math.max(16, Math.min(bounds.width - 16, x));
      const top = Math.max(12, Math.min(bounds.height - 12, y));
      chip.style.transform = `translate3d(${left}px, ${top}px, 0) translate(-50%, -50%)`;
      chip.style.opacity = String(opacity);
      if (chip.hidden) chip.hidden = false;
    }
  }

  function chooseWinner(winner, speak = false) {
    if (story.dataset.winner === winner) return;
    story.dataset.winner = winner;
    for (const button of winnerButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.arbWinner === winner));
    }
    if (speak) {
      const player = winner === "blue" ? "Blue" : "Orange";
      announcement.textContent = `${player} wins. The winning side returns 105 units and the other returns zero. The result is a gain of five units.`;
    }
  }

  function showBeat(index, speak = false) {
    const enteredResult = index === lastBeat && beat !== lastBeat;
    beat = index;
    story.dataset.beat = String(index);
    updateEvents();

    for (const { element, first, last } of reveals) {
      const visible = index >= first && index <= last;
      setVisible(element, visible);
    }

    for (const step of steps) {
      if (Number(step.dataset.arbBeat) === index) {
        step.setAttribute("aria-current", "step");
        if (speak) announcement.textContent = step.getAttribute("aria-label") || step.textContent.trim();
      } else {
        step.removeAttribute("aria-current");
      }
    }

    previous.setAttribute("aria-disabled", String(index === 0));
    next.setAttribute("aria-disabled", String(index === lastBeat));
    if (enteredResult) {
      winnerSelected = false;
      chooseWinner("blue", speak);
    }
    updateFlights();
    updateProgress();
  }

  function pause() {
    playback = "idle";
    previousFrame = null;
    cancelAnimationFrame(frameId);
    updateControls();
  }

  function startPlayback(mode) {
    cancelAnimationFrame(frameId);
    previousFrame = null;
    playback = mode;
    updateControls();
    frameId = requestAnimationFrame(advance);
  }

  function advance(timestamp) {
    if (previousFrame !== null) elapsed += timestamp - previousFrame;
    previousFrame = timestamp;

    if (playback === "preview" && elapsed >= eventAt[beat]) {
      elapsed = eventAt[beat];
      updateEvents();
      updateFlights();
      updateProgress();
      pause();
      return;
    }

    if (elapsed >= durations[beat]) {
      if (beat === lastBeat) {
        elapsed = durations[lastBeat];
        complete = true;
        updateProgress();
        pause();
        return;
      }

      elapsed = 0;
      showBeat(beat + 1, true);
    } else {
      updateEvents();
      updateFlights();
      updateProgress();
    }

    frameId = requestAnimationFrame(advance);
  }

  function play() {
    if (complete) {
      elapsed = 0;
      complete = false;
      chooseWinner("both");
      showBeat(0, true);
    }
    startPlayback("play");
  }

  function focusStory() {
    if (window.innerWidth > 780 && window.innerHeight >= 700) return;
    clearTimeout(focusTimer);
    const align = () => {
      if (story.getBoundingClientRect().top > window.innerHeight * 0.16) {
        story.scrollIntoView({ block: "start", behavior: reducedMotion.matches ? "instant" : "smooth" });
      }
    };
    requestAnimationFrame(align);
    if (!reducedMotion.matches) focusTimer = setTimeout(align, 500);
  }

  function moveTo(index) {
    if (!Number.isInteger(index) || index < 0 || index > lastBeat) return;
    pause();
    complete = index === lastBeat;
    const eventTime = eventAt[index] || 0;
    elapsed = complete ? durations[lastBeat] : reducedMotion.matches ? eventTime : 0;
    if (index < lastBeat) chooseWinner("both");
    showBeat(index, true);
    focusStory();
    if (eventTime && !reducedMotion.matches) startPlayback("preview");
    else updateControls();
  }

  playButton.addEventListener("click", () => {
    if (playback === "play") pause();
    else {
      play();
      focusStory();
    }
  });
  previous.addEventListener("click", () => moveTo(beat - 1));
  next.addEventListener("click", () => moveTo(beat + 1));

  for (const step of steps) {
    step.addEventListener("click", () => moveTo(Number(step.dataset.arbBeat)));
  }

  for (const button of winnerButtons) {
    button.addEventListener("click", () => {
      winnerSelected = true;
      chooseWinner(button.dataset.arbWinner, true);
    });
  }

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) return;
    if (playback === "preview") {
      elapsed = eventAt[beat];
      updateEvents();
      updateFlights();
      updateProgress();
    }
    if (playback !== "idle") pause();
  });
  reducedMotion.addEventListener("change", (event) => {
    if (!event.matches) return;
    if (eventAt[beat] && elapsed < eventAt[beat]) {
      elapsed = eventAt[beat];
      updateEvents();
      updateFlights();
      updateProgress();
    }
    if (playback !== "idle") pause();
  });

  progress.max = 1;
  showBeat(0);
  chooseWinner("both");
  updateControls();
  story.dataset.enhanced = "true";
  for (const controls of story.querySelectorAll("[data-arb-controls]")) controls.hidden = false;
  if (flightLayer) window.addEventListener("resize", updateFlights);

  const preview = document.querySelector("[data-arb-preview]");
  const previewButtons = [...preview.querySelectorAll("[data-arb-choose]")];
  const previewAnnouncement = preview.querySelector("[data-arb-preview-live]");

  for (const button of previewButtons) {
    button.addEventListener("click", () => {
      const winner = button.dataset.arbChoose;
      if (preview.dataset.winner === winner) return;
      preview.dataset.winner = winner;
      for (const option of previewButtons) {
        option.setAttribute("aria-pressed", String(option === button));
      }
      const player = winner === "blue" ? "Blue" : "Orange";
      previewAnnouncement.textContent = player + " wins. 105 returned, 5 units more than the total stake.";
    });
  }

  document.querySelector("[data-arb-start]").addEventListener("click", () => {
    if (playback !== "play") play();
  });
  for (const control of document.querySelectorAll("[data-arb-preview-controls]")) control.hidden = false;
})();
