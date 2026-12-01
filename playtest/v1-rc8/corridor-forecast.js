function forecastCorridorInWorker(inputs, signal, onSettlement) {
  if (signal?.aborted) return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    const worker = new Worker(corridorForecastWorker || "corridor-planning-worker.js");
    const finish = (result, error) => {
      worker.terminate();
      signal?.removeEventListener("abort", abort);
      if (error) reject(new Error("Unable to run the forecast in a worker"));
      else resolve(result);
    };
    const abort = () => finish(null);
    signal?.addEventListener("abort", abort, {once: true});
    worker.onmessage = ({data}) => {
      if (Number.isInteger(data?.replayYear)) onSettlement?.(data.replayYear);
      else finish(data);
    };
    worker.onerror = (event) => { event.preventDefault(); finish(null, true); };
    worker.onmessageerror = () => finish(null, true);
    try {
      worker.postMessage(inputs);
    } catch {
      finish(null, true);
    }
  });
}

async function runCorridorForecast(inputs, signal, makeSteps) {
  if (signal.aborted) return null;
  if (inputs && location.protocol !== "file:" && typeof Worker === "function") {
    try {
      const result = await forecastCorridorInWorker(inputs, signal);
      if (result) return result;
    } catch {
      // The same generator supports offline or restricted browsers.
    }
  }
  const steps = makeSteps();
  while (!signal.aborted) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (signal.aborted) return null;
    const step = steps.next();
    if (step.done) return step.value;
  }
  return null;
}
