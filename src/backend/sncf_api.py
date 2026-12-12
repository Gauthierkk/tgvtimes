"""SNCF API client for querying train schedules via Navitia API."""

from concurrent.futures import ThreadPoolExecutor
from typing import Any

import requests

from config import get_logger

# Set up logging
logger = get_logger(__name__)

# Upper limit of API requests in flight at the same time.
MAX_PARALLEL_REQUESTS = 4


class SNCFAPIClient:
    """Client for interacting with the Navitia SNCF API."""

    def __init__(self, api_key: str):
        """
        Initialize the SNCF API client.

        Args:
            api_key: Navitia API key for authentication
        """
        self.api_key = api_key
        self.base_url = "https://api.navitia.io/v1/"
        self.headers = {"Authorization": api_key}
        # One session keeps the HTTPS connection open between calls.
        self.session = requests.Session()
        self.session.headers.update(self.headers)

    def get_station_id(self, station_name: str) -> str | None:
        """
        Get the station ID from the station name.

        Args:
            station_name: Name of the station to search for

        Returns:
            Station ID if found, None otherwise
        """
        try:
            logger.debug(f"Searching for station: {station_name}")
            response = self.session.get(
                f"{self.base_url}coverage/sncf/places",
                params={"q": station_name, "type[]": "stop_area"},
                timeout=10,
            )
            response.raise_for_status()
            places = response.json().get("places")
            if places:
                station_id = places[0]["id"]
                logger.debug(f"Found station ID: {station_id} for {station_name}")
                return station_id
            logger.warning(f"No station found for: {station_name}")
            return None
        except requests.exceptions.RequestException as e:
            logger.error(f"API error while searching for station {station_name}: {e}")
            raise
        except Exception as e:
            logger.error(f"Unexpected error while searching for station {station_name}: {e}")
            raise

    def get_journeys(
        self,
        departure_station_id: str,
        arrival_station_id: str,
        count: int = 20,
        datetime: str | None = None,
    ) -> list[dict[str, Any]]:
        """
        Get journey information between two stations.

        Args:
            departure_station_id: ID of the departure station
            arrival_station_id: ID of the arrival station
            count: Number of journeys to retrieve (default: 20)
            datetime: Optional datetime string in format YYYYMMDDTHHmmss

        Returns:
            List of journey dictionaries with schedule information
        """
        try:
            logger.debug(f"Fetching journeys from {departure_station_id} to {arrival_station_id}")
            logger.debug(f"Parameters: count={count}, datetime={datetime}")

            params = {
                "from": departure_station_id,
                "to": arrival_station_id,
                "count": count,
                "data_freshness": "realtime",  # Request real-time data when available
            }
            if datetime:
                params["datetime"] = datetime

            response = self.session.get(
                f"{self.base_url}coverage/sncf/journeys",
                params=params,
                timeout=15,
            )
            response.raise_for_status()

            journeys = response.json().get("journeys", [])
            logger.debug(f"Successfully retrieved {len(journeys)} journeys")
            return journeys

        except requests.exceptions.Timeout:
            logger.error("Request timed out while fetching journeys")
            raise
        except requests.exceptions.RequestException as e:
            logger.error(f"API error while fetching journeys: {e}")
            raise
        except Exception as e:
            logger.error(f"Unexpected error while fetching journeys: {e}")
            raise

    def get_journeys_for_routes(
        self,
        routes: list[tuple[str, str]],
        count: int = 20,
        datetime: str | None = None,
        skip_errors: bool = False,
    ) -> list[list[dict[str, Any]]]:
        """
        Get journeys for several routes at the same time.

        Args:
            routes: List of (departure_station_id, arrival_station_id) pairs
            count: Number of journeys to retrieve per route (default: 20)
            datetime: Optional datetime string in format YYYYMMDDTHHmmss
            skip_errors: If True, a route that fails gives an empty list

        Returns:
            One list of journeys per route, in the same order as routes
        """
        if not routes:
            return []

        def fetch(route: tuple[str, str]) -> list[dict[str, Any]]:
            try:
                return self.get_journeys(route[0], route[1], count=count, datetime=datetime)
            except Exception as e:
                if not skip_errors:
                    raise
                logger.debug(f"No journeys found for {route[0]} to {route[1]}: {e}")
                return []

        with ThreadPoolExecutor(max_workers=min(MAX_PARALLEL_REQUESTS, len(routes))) as pool:
            return list(pool.map(fetch, routes))

    def search_train_by_number(
        self, train_number: str, routes: list[tuple[str, str]], datetime: str | None = None
    ) -> list[dict[str, Any]]:
        """
        Search for trains by train number across the given routes.

        Args:
            train_number: Train number to search for (e.g., "6611")
            routes: List of (departure_station_id, arrival_station_id) pairs to search
            datetime: Optional datetime string in format YYYYMMDDTHHmmss

        Returns:
            List of matching journey dictionaries
        """
        try:
            logger.info(f"Searching for train number: {train_number}")
            matching_journeys = []

            results = self.get_journeys_for_routes(
                routes, count=50, datetime=datetime, skip_errors=True
            )
            for journeys in results:
                # Filter for matching train number
                for journey in journeys:
                    for section in journey.get("sections", []):
                        if section.get("type") == "public_transport":
                            display_info = section.get("display_informations", {})
                            headsign = display_info.get("headsign", "")
                            if train_number.upper() in headsign.upper():
                                matching_journeys.append(journey)
                                break

            msg = f"Found {len(matching_journeys)} journeys matching train number"
            logger.info(f"{msg} {train_number}")
            return matching_journeys

        except Exception as e:
            logger.error(f"Error searching for train number {train_number}: {e}")
            raise
