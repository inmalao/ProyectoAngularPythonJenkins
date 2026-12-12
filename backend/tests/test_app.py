import pytest

import app as modulo


@pytest.fixture
def client():
    modulo.reset_db()
    return modulo.app.test_client()


def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.get_json() == {"status": "ok"}


def test_listar_tareas(client):
    r = client.get("/api/tareas")
    assert r.status_code == 200
    assert len(r.get_json()) == 2


def test_crear_tarea(client):
    r = client.post("/api/tareas", json={"titulo": "Nueva"})
    assert r.status_code == 201
    assert r.get_json()["titulo"] == "Nueva"
    assert len(client.get("/api/tareas").get_json()) == 3


def test_crear_tarea_sin_titulo(client):
    assert client.post("/api/tareas", json={"titulo": "  "}).status_code == 400


def test_completar_y_borrar(client):
    r = client.patch("/api/tareas/2", json={"completada": True})
    assert r.get_json()["completada"] is True
    assert client.delete("/api/tareas/2").status_code == 204
    assert client.patch("/api/tareas/2", json={}).status_code == 404
