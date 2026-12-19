CREATE TABLE rq_ghosts (
    seq BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    id CHAR(24) NOT NULL UNIQUE,
    key_hash CHAR(64) NOT NULL,
    created BIGINT UNSIGNED NOT NULL,
    net VARCHAR(64) NOT NULL,
    course VARCHAR(64) NOT NULL,
    side VARCHAR(5) NOT NULL,
    laps INT UNSIGNED NULL,
    seconds DOUBLE NULL,
    payload MEDIUMTEXT NOT NULL,
    INDEX rq_routes (net, course, laps, side, seq)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE rq_rides (
    owner_hash CHAR(64) NOT NULL,
    start_ms BIGINT UNSIGNED NOT NULL,
    ride_month CHAR(7) NOT NULL,
    payload TEXT NOT NULL,
    PRIMARY KEY (owner_hash, start_ms),
    INDEX rq_months (owner_hash, ride_month)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
