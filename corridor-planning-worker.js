importScripts("corridor-model.js", "corridor-planning.js");

self.onmessage = ({data: {scenario, run, a, b, opening, mode, followup, contractImpact, bookingOffer, expansionOffer}}) => {
  if (scenario.freight) importScripts("corridor-network.js");
  if (scenario.strategy) importScripts("corridor-long.js");
  if (scenario.industry) importScripts("corridor-industry.js");
  if (scenario.cooperation) importScripts("corridor-cooperation.js");
  if (scenario.power) importScripts("corridor-power.js");
  if (scenario.warehouses) importScripts("corridor-stock.js");
  if (scenario.marketCycles) importScripts("corridor-market-cycles.js");
  if (bookingOffer) {
    self.postMessage(finishCorridorForecast(corridorBookingReviewForecast(scenario, run, bookingOffer, expansionOffer)));
  } else if (contractImpact) {
    const {year, group} = contractImpact;
    self.postMessage(finishCorridorForecast(corridorContractImpactForecast(scenario, run, year, group)));
  } else if (opening) {
    importScripts("corridor-opening.js");
    self.postMessage(finishCorridorForecast(corridorOpeningPairForecast(scenario, opening.sides, opening.seed, true)));
  } else {
    self.postMessage(compareCorridorPlans(scenario, run, a, b, true, mode, followup));
  }
};
