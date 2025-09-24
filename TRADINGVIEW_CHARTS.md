# TradingView Charts Integration

This project now includes TradingView's lightweight-charts library for professional-grade financial charting with live data feeds.

## Features Implemented

### 📊 TradingView Lightweight Charts
- **Professional Charting**: High-performance candlestick charts using TradingView's open-source library
- **Live Data Feeds**: Real-time price updates for all supported assets
- **Market Status Indicators**: Shows when markets are open/closed with next opening times

### 💰 Supported Assets & Data Sources

| Asset | Symbol | Data Source | Market Hours | Status |
|-------|--------|-------------|--------------|---------|
| **Bitcoin** | sBTC | Binance WebSocket | 24/7 | ✅ Live |
| **Ethereum** | sETH | Binance WebSocket | 24/7 | ✅ Live |
| **Gold** | sGOLD | Simulated Forex | Mon-Fri 00:00-21:00 UTC | ⚠️ Demo |
| **EUR/USD** | sEURUSD | Simulated Forex | Mon-Fri 00:00-21:00 UTC | ⚠️ Demo |
| **Nifty 50** | sNIFTY | Simulated NSE | Mon-Fri 09:15-15:30 IST | ⚠️ Demo |

### 🕐 Market Status Detection

The application automatically detects market status:

- **Crypto Markets (BTC/ETH)**: Always open (24/7)
- **Forex Markets (Gold/EUR-USD)**: Closed on weekends, open Mon-Fri 00:00-21:00 UTC
- **Indian Markets (Nifty)**: Closed on weekends, open Mon-Fri 09:15-15:30 IST

When markets are closed, the system shows:
- Clear "MARKET CLOSED" indicator
- Reason for closure
- Next opening time

### 🎯 Chart Features

- **Real-time Updates**: Live price feeds with WebSocket connections
- **Trade Markers**: Your buy/sell positions displayed on the chart
- **Professional UI**: Dark theme optimized for trading
- **Responsive Design**: Adapts to different screen sizes
- **Price Change Indicators**: Shows percentage change with color coding

### 🔄 Chart Type Selection

Users can switch between:
- **TradingView Charts**: Professional lightweight-charts implementation
- **ApexCharts**: Original chart implementation (for comparison)

## Technical Implementation

### Dependencies Added
```bash
npm install lightweight-charts
```

### Key Components

1. **TradingViewChart Component** (`src/components/tradingViewChart.jsx`)
   - Main chart component using TradingView's lightweight-charts
   - Market status detection and display
   - Live data feeds and WebSocket connections
   - Trade marker integration

2. **Market Configuration** (`MARKET_CONFIG`)
   - Asset-specific settings (symbols, exchanges, hours)
   - Market status logic for different asset types
   - Timezone handling for global markets

3. **Data Sources**
   - **Binance API**: Real crypto data for BTC/ETH
   - **Simulated Data**: Demo feeds for Gold, EUR/USD, Nifty
   - **WebSocket Streams**: Live price updates

### Usage

The chart automatically loads when you select an asset from the dropdown. The market status indicator shows whether the market is currently open or closed, along with relevant information about trading hours.

## Future Enhancements

- Integration with real forex data providers (Alpha Vantage, OANDA)
- NSE API integration for real Indian market data
- Additional chart types (line, area, volume)
- Technical indicators (RSI, MACD, Moving Averages)
- Chart drawing tools and annotations

## Notes

- Crypto markets (BTC/ETH) use real Binance data
- Forex and Nifty markets currently use simulated data for demo purposes
- Market status detection works for all supported markets
- Charts automatically resize when panels are opened/closed
