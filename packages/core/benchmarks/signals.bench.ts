import { bench, do_not_optimize, group, run } from "mitata";
import {
  computed,
  effect,
  flush,
  scope,
  signal,
  signalArray,
  signalMap,
  signalSet,
  untracked,
} from "@hellajs/core";

const CREATE_COUNT = 1000;
const FAN_OUT = 100;
const CHAIN_DEPTH = 50;
const BATCH_WRITES = 100;
const SCOPE_EFFECTS = 10;
const COLLECTION_SIZE = 100;

group("Signal", () => {
  bench(`create ${CREATE_COUNT} signals`, () => {
    const signals = [];
    for (let i = 0; i < CREATE_COUNT; i++) {
      signals.push(signal(i));
    }
    return do_not_optimize(signals);
  });

  const readSig = signal(42);
  bench("read", () => do_not_optimize(readSig()));

  const rawSig = signal(0);
  let rawVal = 0;
  bench("write (no subscribers)", () => {
    rawSig(++rawVal);
  });

  const noopSig = signal(0);
  bench("write (equal value no-op)", () => {
    noopSig(0);
  });

  const eqSig = signal({ id: 1 }, { equals: (a, b) => a.id === b.id });
  effect(eqSig);
  bench("write (custom equals no-op)", () => {
    eqSig({ id: 1 });
  });

  const sub1 = signal(0);
  let sink1 = 0;
  effect(() => {
    sink1 = sub1();
  });
  let sub1Val = 0;
  bench("write + flush (1 subscriber)", () => {
    sub1(++sub1Val);
    flush();
    return do_not_optimize(sink1);
  });

  const fanSig = signal(0);
  let fanSink = 0;
  for (let i = 0; i < FAN_OUT; i++) {
    effect(() => {
      fanSink += fanSig();
    });
  }
  let fanVal = 0;
  bench(`write + flush (${FAN_OUT} subscribers)`, () => {
    fanSig(++fanVal);
    flush();
    return do_not_optimize(fanSink);
  });
});

group("Computed", () => {
  const simpleSrc = signal(0);
  const simpleComp = computed(() => simpleSrc() * 2);
  simpleComp();
  let simpleVal = 0;
  bench("simple (write + read)", () => {
    simpleSrc(++simpleVal);
    return do_not_optimize(simpleComp());
  });

  const diamondA = signal(0);
  const diamondB = computed(() => diamondA() + 1);
  const diamondC = computed(() => diamondA() + 2);
  const diamondD = computed(() => diamondB() + diamondC());
  diamondD();
  let diamondVal = 0;
  bench("diamond (A -> B,C -> D)", () => {
    diamondA(++diamondVal);
    return do_not_optimize(diamondD());
  });

  const chainSrc = signal(0);
  let chainHead: () => number = chainSrc;
  for (let i = 0; i < CHAIN_DEPTH; i++) {
    const prev = chainHead;
    chainHead = computed(() => prev() + 1);
  }
  chainHead();
  let chainVal = 0;
  bench(`deep chain (${CHAIN_DEPTH} deep)`, () => {
    chainSrc(++chainVal);
    return do_not_optimize(chainHead());
  });

  const skipSrc = signal(0);
  const skipParity = computed(() => skipSrc() >= 0);
  let skipRuns = 0;
  effect(() => {
    skipParity();
    skipRuns++;
  });
  let skipVal = 0;
  bench("skip-update (equal result + flush)", () => {
    skipSrc(++skipVal);
    flush();
    return do_not_optimize(skipRuns);
  });

  const cond = signal(true);
  const branchA = signal(1);
  const branchB = signal(2);
  const dynamic = computed(() => (cond() ? branchA() : branchB()));
  dynamic();
  let flip = false;
  bench("dynamic branch switch", () => {
    flip = !flip;
    cond(flip);
    return do_not_optimize(dynamic());
  });
});

group("Effect, Flush & Scope", () => {
  const effSrc = signal(0);
  bench("effect create + dispose", () => {
    const stop = effect(effSrc);
    stop();
  });

  const cleanSrc = signal(0);
  let cleanCount = 0;
  const cleanup = () => {
    cleanCount++;
  };
  effect(() => {
    cleanSrc();
    return cleanup;
  });
  let cleanVal = 0;
  bench("effect with cleanup (write + flush)", () => {
    cleanSrc(++cleanVal);
    flush();
    return do_not_optimize(cleanCount);
  });

  const coalA = signal(0);
  const coalB = signal(0);
  let coalSink = 0;
  effect(() => {
    coalSink = coalA() + coalB();
  });
  let coalTick = 0;
  bench(`same-tick coalescing (${BATCH_WRITES} write pairs + 1 flush)`, () => {
    for (let i = 0; i < BATCH_WRITES; i++) {
      coalTick++;
      coalA(coalTick);
      coalB(coalTick);
    }
    flush();
    return do_not_optimize(coalSink);
  });

  const syncA = signal(0);
  const syncB = signal(0);
  let syncSink = 0;
  effect(() => {
    syncSink = syncA() + syncB();
  });
  let syncTick = 0;
  bench(`per-write flush (${BATCH_WRITES} write pairs + ${BATCH_WRITES} flushes)`, () => {
    for (let i = 0; i < BATCH_WRITES; i++) {
      syncTick++;
      syncA(syncTick);
      syncB(syncTick);
      flush();
    }
    return do_not_optimize(syncSink);
  });

  const scopeSrc = signal(0);
  bench(`scope (${SCOPE_EFFECTS} effects create + dispose)`, () => {
    const stop = scope(() => {
      for (let i = 0; i < SCOPE_EFFECTS; i++) {
        effect(scopeSrc);
      }
    });
    stop();
  });
});

group("Untracked", () => {
  const trackTrigger = signal(0);
  const trackedDep = signal(1);
  const trackedComp = computed(() => trackTrigger() + trackedDep());
  trackedComp();
  let trackVal = 0;
  bench("tracked read inside computed", () => {
    trackTrigger(++trackVal);
    return do_not_optimize(trackedComp());
  });

  const untrackTrigger = signal(0);
  const untrackedDep = signal(1);
  const untrackedComp = computed(() => untrackTrigger() + untracked<number>(untrackedDep));
  untrackedComp();
  let untrackVal = 0;
  bench("untracked read inside computed", () => {
    untrackTrigger(++untrackVal);
    return do_not_optimize(untrackedComp());
  });
});

group("signalArray", () => {
  const arrSeed = Array.from({ length: COLLECTION_SIZE }, (_, i) => i);
  bench(`create (${COLLECTION_SIZE} items)`, () => do_not_optimize(signalArray(arrSeed)));

  const arr = signalArray(arrSeed);
  let arrSink = 0;
  for (let i = 0; i < COLLECTION_SIZE; i++) {
    effect(() => {
      arrSink = arr.get(i) ?? 0;
    });
  }
  let arrVal = 0;
  bench(`set existing + flush (granular 1/${COLLECTION_SIZE})`, () => {
    arr.set(0, ++arrVal);
    flush();
    return do_not_optimize(arrSink);
  });

  const structArr = signalArray(arrSeed);
  let lenSink = 0;
  effect(() => {
    lenSink = structArr.length();
  });
  let pushVal = 0;
  bench("push + pop + flush (structural)", () => {
    structArr.push(++pushVal);
    structArr.pop();
    flush();
    return do_not_optimize(lenSink);
  });

  const recArr = signalArray(arrSeed);
  const recNext = arrSeed.slice();
  let recArrSink = 0;
  effect(() => {
    recArrSink = recArr.get(0) ?? 0;
  });
  let recArrVal = 0;
  bench(`reconcile (1/${COLLECTION_SIZE} changed) + flush`, () => {
    recNext[0] = ++recArrVal;
    recArr(recNext);
    flush();
    return do_not_optimize(recArrSink);
  });
});

group("signalMap", () => {
  const mapSeed: [string, number][] = Array.from({ length: COLLECTION_SIZE }, (_, i) => [
    `k${i}`,
    i,
  ]);
  bench(`create (${COLLECTION_SIZE} entries)`, () => do_not_optimize(signalMap(mapSeed)));

  const map = signalMap(mapSeed);
  let mapSink = 0;
  for (let i = 0; i < COLLECTION_SIZE; i++) {
    const handle = map.entry(`k${i}`);
    effect(() => {
      mapSink = handle() ?? 0;
    });
  }
  let mapVal = 0;
  bench(`set existing + flush (granular 1/${COLLECTION_SIZE})`, () => {
    map.set("k0", ++mapVal);
    flush();
    return do_not_optimize(mapSink);
  });

  const structMap = signalMap(mapSeed);
  const stableEntry = structMap.entry("k0");
  let mapStableRuns = 0;
  effect(() => {
    stableEntry();
    mapStableRuns++;
  });
  let mapSizeSink = 0;
  effect(() => {
    mapSizeSink = structMap.size();
  });
  let mapStructVal = 0;
  bench("set + delete + flush (structural)", () => {
    structMap.set("temp", ++mapStructVal);
    structMap.delete("temp");
    flush();
    return do_not_optimize(mapSizeSink + mapStableRuns);
  });

  const recMap = signalMap(mapSeed);
  const recNextMap = new Map(mapSeed);
  let recMapSink = 0;
  const recEntry = recMap.entry("k0");
  effect(() => {
    recMapSink = recEntry() ?? 0;
  });
  let recMapVal = 0;
  bench(`reconcile (1/${COLLECTION_SIZE} changed) + flush`, () => {
    recNextMap.set("k0", ++recMapVal);
    recMap(recNextMap);
    flush();
    return do_not_optimize(recMapSink);
  });
});

group("signalSet", () => {
  const setSeed = Array.from({ length: COLLECTION_SIZE }, (_, i) => i);
  bench(`create (${COLLECTION_SIZE} values)`, () => do_not_optimize(signalSet(setSeed)));

  const noopSet = signalSet(setSeed);
  bench("add (existing no-op)", () => {
    noopSet.add(0);
  });

  const toggleSet = signalSet(setSeed);
  let toggleSink = false;
  for (let i = 0; i < COLLECTION_SIZE; i++) {
    effect(() => {
      toggleSink = toggleSet.has(i);
    });
  }
  effect(() => {
    toggleSink = toggleSet.has(-1);
  });
  bench(`add + delete + flush (targeted 1/${COLLECTION_SIZE + 1})`, () => {
    toggleSet.add(-1);
    flush();
    toggleSet.delete(-1);
    flush();
    return do_not_optimize(toggleSink);
  });

  const recSet = signalSet(setSeed);
  const recNextA = new Set(setSeed);
  const recNextB = new Set(setSeed);
  recNextB.delete(0);
  recNextB.add(-1);
  let recSetSink = false;
  effect(() => {
    recSetSink = recSet.has(-1);
  });
  let useB = false;
  bench(`reconcile (1/${COLLECTION_SIZE} changed) + flush`, () => {
    useB = !useB;
    recSet(useB ? recNextB : recNextA);
    flush();
    return do_not_optimize(recSetSink);
  });
});

await run({ colors: true });
