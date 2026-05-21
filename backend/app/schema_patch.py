from sqlalchemy import inspect, text


def ensure_schema_extensions(engine) -> None:
    inspector = inspect(engine)
    if "findings" not in inspector.get_table_names():
        return

    existing_columns = {column["name"] for column in inspector.get_columns("findings")}
    required_columns = {
        "service_name": "ALTER TABLE findings ADD COLUMN service_name VARCHAR(100) NOT NULL DEFAULT 'AWS'",
        "resource_name": "ALTER TABLE findings ADD COLUMN resource_name VARCHAR(255) NOT NULL DEFAULT ''",
        "region": "ALTER TABLE findings ADD COLUMN region VARCHAR(50) NOT NULL DEFAULT 'unknown'",
    }

    with engine.begin() as connection:
        for column_name, statement in required_columns.items():
            if column_name not in existing_columns:
                connection.execute(text(statement))
