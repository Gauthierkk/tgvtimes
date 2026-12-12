"""Tests for the SNCF API client. No network: the HTTP session is replaced."""

from backend import SNCFAPIClient


class FakeResponse:
    def __init__(self, payload):
        self.payload = payload

    def raise_for_status(self):
        pass

    def json(self):
        return self.payload


class FakeSession:
    """Records each GET and answers from a function of the query parameters."""

    def __init__(self, answer):
        self.answer = answer
        self.calls = []

    def get(self, url, params=None, timeout=None):
        self.calls.append((url, params, timeout))
        return FakeResponse(self.answer(params))


def make_client(answer):
    client = SNCFAPIClient("test-key")
    client.session = FakeSession(answer)
    return client


def journey(headsign):
    return {
        "sections": [{"type": "public_transport", "display_informations": {"headsign": headsign}}]
    }


def test_station_name_is_sent_as_a_parameter_not_pasted_in_the_url():
    client = make_client(lambda params: {"places": [{"id": "stop_area:X"}]})

    assert client.get_station_id("Aix & Co?type[]=address") == "stop_area:X"

    url, params, timeout = client.session.calls[0]
    assert "?" not in url
    assert params == {"q": "Aix & Co?type[]=address", "type[]": "stop_area"}
    assert timeout


def test_routes_keep_their_order():
    client = make_client(lambda params: {"journeys": [{"from": params["from"]}]})

    results = client.get_journeys_for_routes([("a", "z"), ("b", "z"), ("c", "z")])

    assert results == [[{"from": "a"}], [{"from": "b"}], [{"from": "c"}]]


def test_search_train_by_number_searches_the_given_routes_in_both_directions():
    def answer(params):
        if (params["from"], params["to"]) == ("b", "a"):
            return {"journeys": [journey("6612"), journey("9999")]}
        return {"journeys": [journey("1234")]}

    client = make_client(answer)

    found = client.search_train_by_number("6612", [("a", "b"), ("b", "a")])

    assert found == [journey("6612")]


def test_search_train_by_number_skips_a_route_that_fails():
    def answer(params):
        if params["from"] == "a":
            raise RuntimeError("boom")
        return {"journeys": [journey("6612")]}

    client = make_client(answer)

    assert client.search_train_by_number("6612", [("a", "b"), ("b", "a")]) == [journey("6612")]
