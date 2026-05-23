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
        "owner_name": "ALTER TABLE findings ADD COLUMN owner_name VARCHAR(120) NOT NULL DEFAULT ''",
        "review_notes": "ALTER TABLE findings ADD COLUMN review_notes TEXT NOT NULL DEFAULT ''",
    }

    with engine.begin() as connection:
        for column_name, statement in required_columns.items():
            if column_name not in existing_columns:
                connection.execute(text(statement))

        if "finding_activities" not in inspector.get_table_names():
            connection.execute(
                text(
                    """
                    CREATE TABLE finding_activities (
                        id SERIAL PRIMARY KEY,
                        finding_id INTEGER NOT NULL REFERENCES findings(id) ON DELETE CASCADE,
                        event_type VARCHAR(50) NOT NULL,
                        message TEXT NOT NULL,
                        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
                    )
                    """
                )
            )

        if "audit_events" not in inspector.get_table_names():
            connection.execute(
                text(
                    """
                    CREATE TABLE audit_events (
                        id SERIAL PRIMARY KEY,
                        category VARCHAR(50) NOT NULL,
                        event_type VARCHAR(50) NOT NULL,
                        actor_name VARCHAR(120) NOT NULL DEFAULT 'System',
                        actor_role VARCHAR(20) NOT NULL DEFAULT 'system',
                        message TEXT NOT NULL,
                        target_type VARCHAR(50) NOT NULL DEFAULT 'system',
                        target_label VARCHAR(255) NOT NULL DEFAULT '',
                        target_path VARCHAR(255) NOT NULL DEFAULT '',
                        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
                    )
                    """
                )
            )
