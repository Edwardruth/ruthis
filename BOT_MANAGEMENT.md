# Bot Management Guide

This document explains how to manage the trading bot system in GLUDO.

## Overview

The trading bot system automatically executes trades based on technical analysis signals. It supports multiple position scaling and advanced signal processing.

## Key Features Fixed

### 1. Position Scaling
- **Fixed**: Bot now properly scales from 1 to 4 positions based on signal strength
- **Strong signals**: Can open up to 2 positions at once
- **Progressive scaling**: Gradually builds position size as signals strengthen

### 2. Performance Improvements
- **Caching**: Added local storage caching for positions and prices
- **Parallel processing**: Close all positions now runs in parallel
- **Reduced API calls**: Optimized data fetching with intelligent caching

### 3. Close All Positions
- **Enhanced error handling**: Better error reporting and recovery
- **Parallel execution**: Faster position closing
- **Status feedback**: Clear success/error reporting

## Bot Management Commands

### Using the Bot Manager Script

```bash
# Navigate to backend directory
cd backend

# Start bot scheduler (runs every 30 seconds)
php scripts/bot_manager.php start

# Run bots once
php scripts/bot_manager.php run

# Check bot status
php scripts/bot_manager.php status

# Enable bot for specific user
php scripts/bot_manager.php enable user@example.com

# Disable bot for specific user
php scripts/bot_manager.php disable user@example.com

# Reset all bot data (close all positions)
php scripts/bot_manager.php reset
```

### Using Artisan Commands

```bash
# Run bots once
php artisan bots:run

# Start continuous bot scheduler
php artisan bots:schedule
```

## API Endpoints

### Bot Control
- `POST /api/bot/toggle` - Enable/disable bot
- `POST /api/bot/force-start` - Force start bot immediately
- `GET /api/bot/status` - Get bot status and statistics

### Trading
- `GET /api/trades` - Get user trades
- `POST /api/trades/open` - Open new trade
- `POST /api/trades/close` - Close existing trade

## Bot Configuration

### Signal Processing
The bot uses a hybrid signal approach with 9 different indicators:
1. EMA Crossover (9/20 periods)
2. RSI (14 period)
3. Fractal Breakout (5 period)
4. Parabolic SAR
5. SENTRI (spoofing detection)
6. Liquidity analysis
7. Delta analysis
8. Market structure
9. Volume analysis

### Position Management
- **Maximum positions**: 4 per user
- **Take profit**: 20% of notional
- **Stop loss**: 40% of notional
- **Leverage**: 100x
- **Asset**: sBTC (synthetic Bitcoin)

## Monitoring

### Bot Status
Check bot status using the API or bot manager script:
```bash
php scripts/bot_manager.php status
```

### Logs
Bot execution logs are available in:
- Laravel logs: `storage/logs/laravel.log`
- Console output when running scheduler

### Database
Monitor bot activity through the database:
- `trades` table: All trade records
- `users` table: Bot enabled status
- `jobs` table: Queue status

## Troubleshooting

### Common Issues

1. **Bot not opening positions**
   - Check if user has `bot_enabled = true`
   - Verify API connectivity
   - Check signal strength (needs 4+ signals to agree)

2. **Performance issues**
   - Clear browser cache
   - Check database connection
   - Monitor API response times

3. **Close all positions not working**
   - Check network connectivity
   - Verify user authentication
   - Check console for error messages

### Debug Mode

Enable debug logging by setting in `.env`:
```
LOG_LEVEL=debug
APP_DEBUG=true
```

## Production Deployment

### Using Render.com
1. Deploy backend with worker service
2. Set environment variables
3. Run database migrations
4. Start bot scheduler

### Using Docker
```bash
# Build and run
docker-compose up -d

# Start bot scheduler
docker-compose exec backend php artisan bots:schedule
```

## Security Considerations

- Bot only trades with demo/synthetic assets
- All trades are logged and auditable
- User authentication required for all operations
- Rate limiting on API endpoints

## Performance Metrics

- **Signal processing**: ~100ms per user
- **Position opening**: ~50ms per position
- **Database queries**: Optimized with caching
- **API response time**: <200ms average

## Support

For issues or questions:
1. Check the logs first
2. Use the bot manager script for diagnostics
3. Review this documentation
4. Check the main README.md for general setup
