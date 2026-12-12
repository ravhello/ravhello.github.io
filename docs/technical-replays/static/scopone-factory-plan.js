(() => {
  "use strict";

  // Use hundredths of a simulated second for exact comparisons across sequences.
  const horizon = 2700;
  const firstRelease = 35;
  const assemblyCadence = 165;
  const testTravel = 160;
  const testDuration = {a: 190, b: 235};
  const changeover = 95;
  const packingTravel = 65;
  const packingDuration = 108;
  const deliveryTravel = 45;
  const original = "ababababab";
  const count = original.length;
  const timedFields = ["release", "arrival", "setupStart", "setupEnd", "testStart", "testEnd",
    "packArrival", "packStart", "packEnd", "delivered"];

  function simulate(sequence) {
    const nextLabel = {a: 0, b: 0};
    let tooling = "a";
    let testFree = 0;
    let packFree = 0;
    let idle = 0;
    let changes = 0;
    let setupAtHorizon = 0;
    const lot = Array.from(sequence, (kind, position) => {
      const serial = ++nextLabel[kind];
      const id = serial * 2 - Number(kind === "a");
      const label = `${kind.toUpperCase()}${serial}`;
      const release = firstRelease + position * assemblyCadence;
      const arrival = release + testTravel;
      const setupStart = Math.max(arrival, testFree);
      const setupChanged = tooling !== kind;
      const setupEnd = setupStart + (setupChanged ? changeover : 0);
      const testStart = setupEnd;
      const testEnd = testStart + testDuration[kind];
      const packArrival = testEnd + packingTravel;
      const packStart = Math.max(packArrival, packFree);
      const packEnd = packStart + packingDuration;
      const delivered = packEnd + deliveryTravel;
      if (setupChanged) {
        changes += 1;
        setupAtHorizon += Math.max(0, Math.min(horizon, setupEnd) - setupStart);
      }
      idle += setupStart - testFree;
      tooling = kind;
      testFree = testEnd;
      packFree = packEnd;
      return {id, label, kind, bay: 0, release, arrival, setupStart, setupEnd, setupChanged,
        testStart, testEnd, packArrival, packStart, packEnd, delivered, deliveryIndex: position};
    });
    const output = lot.filter(({delivered}) => delivered <= horizon).length;
    let peak = 0;
    const queuePeaks = lot.filter(({arrival}) => arrival <= horizon).map(({arrival: time}) => {
      const waiting = lot.filter(job => job.arrival <= time && time < job.testStart).length;
      peak = Math.max(peak, waiting);
      return {time: time / 100, peak};
    });
    const makespan = lot.at(-1).delivered;
    const setup = changes * changeover;
    const jobs = lot.map(job => {
      for (const field of timedFields) job[field] /= 100;
      return job;
    });
    return {jobs, packing: [...jobs], queuePeaks, peak, output, changes,
      setupSeconds: setup / 100, visibleSetupSeconds: setupAtHorizon / 100,
      testIdleSeconds: idle / 100, completionTime: makespan / 100, sequence,
      order: jobs.map(({label}) => label), reward: [output, -(idle + setup), -makespan]};
  }

  function* alternatives(sequence) {
    const kinds = [...sequence];
    for (let first = 0; first < kinds.length - 1; first += 1) {
      for (let second = first + 1; second < kinds.length; second += 1) {
        if (kinds[first] === kinds[second]) continue;
        const next = [...kinds];
        [next[first], next[second]] = [next[second], next[first]];
        yield next.join("");
      }
    }
    // Rotation can join one family split across the two ends of the order.
    for (let start = 1; start < sequence.length; start += 1) {
      yield sequence.slice(start) + sequence.slice(0, start);
    }
  }

  function improves(candidate, incumbent) {
    const difference = candidate.reward.findIndex((value, i) => value !== incumbent.reward[i]);
    return difference >= 0 && candidate.reward[difference] > incumbent.reward[difference];
  }

  function summarize({sequence, order, output, changes, setupSeconds, visibleSetupSeconds, completionTime, jobs}) {
    return {sequence, order, output, changes, setupSeconds, visibleSetupSeconds, completionTime,
      deliveredAt: jobs.map(({delivered}) => delivered)};
  }

  function recordRound(incumbent, tested, winner, iteration, evaluated) {
    const rejected = [...tested.values()].filter(run => run !== incumbent && improves(winner, run));
    const worse = rejected.find(run => run.output < incumbent.output) ??
      rejected.find(run => improves(incumbent, run));
    let alternative;
    for (const run of rejected) {
      if (run === worse || (run.output === incumbent.output && run.setupSeconds === incumbent.setupSeconds)) continue;
      if (!alternative || improves(run, alternative)) alternative = run;
    }
    // Sample the evaluated alternatives for the replay and retain the actual winning move.
    const candidates = [worse, alternative, winner].filter(Boolean).map(run => ({
      ...summarize(run), decision: run === winner ? "accepted" : "rejected",
    }));
    return {iteration, evaluated, incumbent: summarize(incumbent), candidates, winner: summarize(winner)};
  }

  window.InsightfullyScoponeFactoryPlan = () => {
    const initial = simulate(original);
    const evaluated = new Map([[original, initial]]);
    const checkpoints = [{...initial, iteration: 0, evaluated: 1}];
    const rounds = [];
    let incumbent = initial;
    for (;;) {
      let winner = incumbent;
      const tested = new Map();
      for (const sequence of alternatives(incumbent.sequence)) {
        if (!evaluated.has(sequence)) evaluated.set(sequence, simulate(sequence));
        const candidate = evaluated.get(sequence);
        tested.set(sequence, candidate);
        if (improves(candidate, winner)) winner = candidate;
      }
      if (winner === incumbent) break;
      rounds.push(recordRound(incumbent, tested, winner, checkpoints.length, evaluated.size));
      incumbent = winner;
      checkpoints.push({...winner, iteration: checkpoints.length, evaluated: evaluated.size});
    }
    return {runs: [checkpoints[0], checkpoints[1], checkpoints.at(-1)], rounds, count,
      horizon: horizon / 100, tested: evaluated.size, improvements: checkpoints.length - 1,
      assemblyCadence: assemblyCadence / 100, changeover: changeover / 100};
  };
})();
