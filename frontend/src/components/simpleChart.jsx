import React from "react";
import TradingViewChart from "./tradingViewChart";

export default function SimpleChart(props) {
  // Redirect to TradingViewChart component for real chart
  return <TradingViewChart {...props} />;
}
