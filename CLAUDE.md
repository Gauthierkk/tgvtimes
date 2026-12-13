# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

TGV Times is a Streamlit web application that displays European high-speed train schedules using the Navitia API. The app works like a real train station departure/arrival board, showing trains departing from or arriving at selected stations.

## Development Philosophy

**IMPORTANT: Console-First Testing**
- All code changes should be tested in the console FIRST before running the Streamlit app
- Use `make data-playground` or individual script functions to test API interactions
- Only run the Streamlit app when explicitly asked or when frontend changes need verification
- This approach saves time and provides faster feedback during development

## Development Commands

### Quick Start with Make
```bash
# Run the application
make app

# Run API playground for exploration (interactive console)
make data-playground

# Update station configuration
make update-stations

# Install dependencies (includes dev dependencies)
make install

# Run linting checks
make lint

# Auto-fix linting issues
make lint-fix

# Format code
make format

# Run tests (to be implemented)
make test

# Clean Python cache files
make clean
```

### Manual Commands

#### Environment Setup
```bash
# Activate virtual environment
source .venv/bin/activate
```

#### Running the Application
```bash
# Run the Streamlit app
streamlit run src/frontend/app.py

# Run API playground for testing (console-based)
python src/api_explo/data_playground.py

# Update station configuration
python src/config/appdata/scripts/manage_stations.py

# Legacy: Run old single-file version
streamlit run src/main.py
```

#### Package Management
This project uses `uv` for dependency management:
```bash
# Install all dependencies including dev tools
uv sync --all-extras

# Install only runtime dependencies
uv sync
```

#### Code Quality
Ruff is configured for linting and formatting:
```bash
# Check linting and formatting
ruff check src/
ruff format --check src/

# Auto-fix issues
ruff check --fix src/

# Format code
ruff format src/
```

Configuration is in `pyproject.toml` under `[tool.ruff]`.

## Architecture

The codebase follows a backend/frontend separation pattern:

### Backend Layer (`src/backend/`)
Handles all external API interactions with the Navitia SNCF API.

- **sncf_api.py**: `SNCFAPIClient` class that encapsulates all Navitia API operations
  - `get_station_id(station_name)`: Resolves station names to Navitia station IDs
  - `get_journeys(departure_id, arrival_id)`: Fetches journey schedules between stations
  - Manages authentication headers and base URL configuration
  - Returns structured data (station IDs, journey lists) to frontend

### Frontend Layer (`src/frontend/`)
Streamlit UI that presents train schedules to users.

- **app.py**: Streamlit application entry point
  - **Station Board Mode**: Users select a single station and toggle between Departures/Arrivals
  - **Train Number Mode**: Search for specific trains by number
  - Smart filtering by destination (departures) or origin (arrivals)
  - Provider filtering (TGV INOUI, OUIGO, TGV Lyria, Eurostar, etc.)
  - Instantiates `SNCFAPIClient` for backend communication
  - Formats and displays journey data (times, durations, delays)
  - Auto-sorts by departure time (departures) or arrival time (arrivals)

- **utils.py**: Helper functions for data processing
  - `format_journey_data()`: Converts API data to pandas DataFrame with sorting
  - `filter_tgv_journeys()`: Filters for high-speed trains by physical mode
  - `apply_row_styling()`: Color-codes delayed trains

### API Integration Details
The backend integrates with Navitia SNCF API (api.navitia.io/v1/):
- Station lookup: `/coverage/sncf/places?q={query}&type[]=stop_area`
- Journey search: `/coverage/sncf/journeys?from={from_id}&to={to_id}`
- Authentication via API key in request headers

### Configuration Layer (`src/config/`)
- **logger.py**: Centralized logging configuration
  - Structured logging with timestamps, levels, module names, function names
  - Logs to both console (INFO+) and file (DEBUG+)

### API Exploration Layer (`src/api_explo/`)
Console-based tools for API exploration and data analysis:

- **data_playground.py**: Interactive console orchestrator for API exploration
  - Provides menu-driven interface to explore API functionality
  - Calls functions from individual script modules
  - Run with `make data-playground` or `python src/api_explo/data_playground.py`

- **scripts/**: Function-based modules for specific operations
  - **api_analysis.py**: Analyze departures from a station to discover operators and train types
    - `analyze_departures()`: Fetch and analyze departure data
    - `print_analysis()`: Format and display operator statistics
    - `run_operator_analysis()`: Complete analysis workflow

  - **inspect_journey_structure.py**: Inspect raw API journey data structures
    - `inspect_journey_structure()`: Fetch sample journey data
    - `print_journey_structure()`: Display formatted JSON structure

  - **check_eurostar.py**: Detect Eurostar trains on Paris-London route
    - `check_eurostar_trains()`: Search for Eurostar services
    - `print_eurostar_check()`: Display formatted results

All scripts are function-based and can be imported/called individually or used through the API playground.

### Application Data (`src/config/appdata/`)
- **stations.json**: Station configuration with IDs, connections, and country codes
  - Each station has: `id` (Navitia ID), `country` (FR/GB), `connections` (list of connected stations)

- **scripts/**: Station management utilities
  - **manage_stations.py**: Tools to maintain station configuration
    - `lookup_station_ids()`: Convert station names to Navitia IDs
    - `check_connection()`: Verify high-speed connections between stations
    - `print_station_lookup()`: Display formatted lookup results
    - Run with `make update-stations` or `python src/config/appdata/scripts/manage_stations.py`

### Supported Operators
- **TGV INOUI**: Standard SNCF high-speed service
- **OUIGO**: Low-cost SNCF high-speed trains
- **TGV Lyria**: France-Switzerland routes
- **Eurostar**: France-UK routes (Paris-London)
- **DB SNCF**: Germany-France routes
- **Trenitalia**: Italian high-speed (planned)
- **Renfe**: Spanish high-speed (planned)

### Dependencies
- **streamlit**: Web UI framework
- **requests**: HTTP client for Navitia API calls
- **pandas**: Data manipulation and display
- **python-dotenv**: Environment variable management

### Development Dependencies
- **ruff**: Fast Python linter and formatter (replaces flake8, black, isort, etc.)
