import pytest

from backend.app.seeds.seed_data import run_seeds


@pytest.fixture(scope="session", autouse=True)
def initialize_test_database():
    run_seeds()
