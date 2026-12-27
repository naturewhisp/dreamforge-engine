PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS runs (
  run_id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('mission','evaluation','dream')),
  started_at TEXT NOT NULL,
  ended_at TEXT,
  end_reason TEXT CHECK (end_reason IN ('completed','budget','unreachable','stopped','error'))
);

-- Livelli approvati, ognuno una volta sola. Gli altri si ricostruiscono applicando i delta.
CREATE TABLE IF NOT EXISTS levels (
  state_hash TEXT PRIMARY KEY,
  level_json TEXT NOT NULL
);

-- Registro in sola aggiunta: è l'unica fonte. active_ms è il tempo di lavoro, pause escluse.
CREATE TABLE IF NOT EXISTS events (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id TEXT NOT NULL REFERENCES runs(run_id),
  type TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  active_ms INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TRIGGER IF NOT EXISTS events_no_update BEFORE UPDATE ON events
BEGIN SELECT RAISE(ABORT, 'events è in sola aggiunta'); END;

CREATE TRIGGER IF NOT EXISTS events_no_delete BEFORE DELETE ON events
BEGIN SELECT RAISE(ABORT, 'events è in sola aggiunta'); END;

-- Tutto il resto è una vista sul registro, quindi non può divergere.
CREATE VIEW IF NOT EXISTS decisions AS
SELECT seq, run_id,
       payload_json ->> '$.decision.decision_id' AS decision_id,
       payload_json ->> '$.decision.task_id' AS task_id,
       payload_json ->> '$.decision.class' AS class,
       payload_json ->> '$.decision.subject' AS subject,
       payload_json ->> '$.decision.outcome' AS outcome,
       payload_json ->> '$.decision.decided_by' AS decided_by,
       payload_json ->> '$.decision.rule_id' AS rule_id,
       payload_json ->> '$.decision.rationale' AS rationale
FROM events WHERE type = 'decision';

CREATE VIEW IF NOT EXISTS tasks AS
SELECT q.run_id,
       q.payload_json ->> '$.task.task_id' AS task_id,
       q.payload_json ->> '$.task.goal' AS goal,
       COALESCE(c.payload_json ->> '$.status', CASE WHEN o.seq IS NULL THEN 'queued' ELSE 'open' END) AS status,
       c.payload_json ->> '$.attempt_id' AS accepted_attempt_id
FROM events q
LEFT JOIN events o ON o.run_id = q.run_id AND o.type = 'task_opened'
  AND o.payload_json ->> '$.task_id' = q.payload_json ->> '$.task.task_id'
LEFT JOIN events c ON c.run_id = q.run_id AND c.type = 'task_closed'
  AND c.payload_json ->> '$.task_id' = q.payload_json ->> '$.task.task_id'
WHERE q.type = 'task_queued';

CREATE VIEW IF NOT EXISTS attempts AS
SELECT p.run_id,
       p.payload_json ->> '$.attempt_id' AS attempt_id,
       p.payload_json ->> '$.task_id' AS task_id,
       p.payload_json ->> '$.delta.author.model_profile_id' AS model_profile_id,
       p.payload_json ->> '$.delta.author.prompt_version_id' AS prompt_version_id,
       p.payload_json -> '$.delta' AS delta_json,
       k.payload_json ->> '$.checked.state_hash' AS result_state_hash,
       k.payload_json ->> '$.checked.evaluation.total' AS total,
       COALESCE(c.payload_json ->> '$.outcome', 'pending') AS outcome,
       c.payload_json ->> '$.rule' AS rule_id
FROM events p
LEFT JOIN events k ON k.run_id = p.run_id AND k.type = 'attempt_checked'
  AND k.payload_json ->> '$.attempt_id' = p.payload_json ->> '$.attempt_id'
LEFT JOIN events c ON c.run_id = p.run_id AND c.type = 'attempt_closed'
  AND c.payload_json ->> '$.attempt_id' = p.payload_json ->> '$.attempt_id'
WHERE p.type = 'attempt_proposed';

-- Solo le transizioni accettate senza riserva entrano nel materiale di studio.
CREATE VIEW IF NOT EXISTS approved_transitions AS
SELECT a.run_id, a.attempt_id, a.task_id, a.delta_json, a.result_state_hash
FROM attempts a
JOIN tasks t ON t.run_id = a.run_id AND t.accepted_attempt_id = a.attempt_id
JOIN runs r ON r.run_id = a.run_id
WHERE r.kind = 'mission' AND t.status = 'accepted';
