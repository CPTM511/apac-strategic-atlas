const bundled = typeof corridorPlanForecast === "function";
if (!bundled) importScripts("corridor-model.js", "corridor-planning.js");

self.onmessage = ({data: {scenario, run, a, b, opening, mode, followup, assessmentDispatch, pairedOperation, pathPlans, contractImpact, bookingOffer, expansionOffer, retainedBookingPlans, turnForecast, replayRecord,
  includeSettledStates, replayProgress, landfall, protectionSite, exposureSite, buildReview, cashReview, through, extended = true}}) => {
  if (!bundled) {
    if (scenario.freight) importScripts("corridor-network.js");
    if (scenario.strategy) importScripts("corridor-long.js");
    if (scenario.industry) importScripts("corridor-industry.js");
    if (scenario.cooperation) importScripts("corridor-cooperation.js");
    if (scenario.power) importScripts("corridor-power.js");
    if (scenario.warehouses) importScripts("corridor-stock.js");
    if (scenario.marketCycles) importScripts("corridor-market-cycles.js");
    if (scenario.naturalHazards) importScripts("corridor-hazards.js");
  }
  if (replayRecord) {
    const onSettlement = replayProgress ? replayYear => self.postMessage({replayYear}) : undefined;
    const game = restoreCorridor(replayRecord, scenario, onSettlement);
    const result = {game};
    if (game) result.reportSnapshots = game.history.map(report => corridorReportSnapshot(scenario, report));
    if (game && includeSettledStates) {
      // Send one shared graph so each historical state keeps the same report and command objects.
      result.settledStates = game.history.map(report => corridorSettledStates.get(report).game);
    }
    self.postMessage(result);
  } else if (turnForecast) {
    self.postMessage(corridorForecastSnapshot(scenario, run));
  } else if (landfall) {
    self.postMessage(finishCorridorForecast(corridorLandfallForecast(scenario, run)));
  } else if (protectionSite) {
    self.postMessage(finishCorridorForecast(corridorProtectionTestForecast(scenario, run, protectionSite)));
  } else if (exposureSite) {
    self.postMessage(finishCorridorForecast(corridorHazardExposureTestForecast(scenario, run, exposureSite)));
  } else if (bookingOffer) {
    self.postMessage(finishCorridorForecast(corridorBookingReviewForecast(scenario, run, bookingOffer, expansionOffer, retainedBookingPlans)));
  } else if (contractImpact) {
    self.postMessage(finishCorridorForecast(corridorContractImpactCalculation(scenario, run, contractImpact)));
  } else if (buildReview) {
    self.postMessage(finishCorridorForecast(corridorBuildReviewForecast(scenario, run, buildReview)));
  } else if (cashReview) {
    self.postMessage(finishCorridorForecast(corridorCashReviewForecast(scenario, run)));
  } else if (opening) {
    if (!bundled) importScripts("corridor-opening.js");
    self.postMessage(finishCorridorForecast(corridorOpeningPairForecast(scenario, opening.sides, opening.seed, true)));
  } else {
    self.postMessage(compareCorridorPlans(scenario, run, a, b, extended, mode, followup, assessmentDispatch, pairedOperation, pathPlans, through));
  }
};
