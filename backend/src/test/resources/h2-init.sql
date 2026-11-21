CREATE DOMAIN IF NOT EXISTS blood_type AS VARCHAR(20);
CREATE DOMAIN IF NOT EXISTS driver_status AS VARCHAR(20);
CREATE ALIAS IF NOT EXISTS btrim AS 'String btrim(String value) { return value == null ? null : value.trim(); }';
CREATE TABLE IF NOT EXISTS persistent_logins (
    username VARCHAR(50) NOT NULL,
    series VARCHAR(64) PRIMARY KEY,
    token VARCHAR(64) NOT NULL,
    last_used TIMESTAMP WITH TIME ZONE NOT NULL
);
