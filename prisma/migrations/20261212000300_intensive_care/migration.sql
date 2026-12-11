BEGIN IMMEDIATE;

-- CreateTable
CREATE TABLE "IcuEpisode" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "stayId" INTEGER NOT NULL,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" DATETIME,
    "disposition" TEXT,
    CHECK (("endedAt" IS NULL) = ("disposition" IS NULL)),
    CHECK ("disposition" IS NULL OR "disposition" IN ('STEP_DOWN', 'DISCHARGED', 'REFERRED')),
    CHECK ("endedAt" IS NULL OR "startedAt" <= "endedAt"),
    CONSTRAINT "IcuEpisode_stayId_fkey" FOREIGN KEY ("stayId") REFERENCES "CareStay" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "IcuObservation" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "episodeId" INTEGER NOT NULL,
    "observedAt" DATETIME NOT NULL,
    "recordedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actorId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "measurements" TEXT NOT NULL,
    "support" TEXT,
    "notes" TEXT,
    "escalation" TEXT,
    "requestKey" TEXT NOT NULL,
    CONSTRAINT "IcuObservation_episodeId_fkey" FOREIGN KEY ("episodeId") REFERENCES "IcuEpisode" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "IcuAcknowledgement" (
    "observationId" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "actorId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "note" TEXT NOT NULL,
    "recordedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "IcuAcknowledgement_observationId_fkey" FOREIGN KEY ("observationId") REFERENCES "IcuObservation" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "IcuEpisode_stayId_startedAt_idx" ON "IcuEpisode"("stayId", "startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "IcuObservation_requestKey_key" ON "IcuObservation"("requestKey");

-- CreateIndex
CREATE INDEX "IcuObservation_episodeId_observedAt_id_idx" ON "IcuObservation"("episodeId", "observedAt", "id");

CREATE UNIQUE INDEX "IcuEpisode_one_open_per_stay" ON "IcuEpisode"("stayId") WHERE "endedAt" IS NULL;

CREATE TRIGGER "IcuObservation_no_update"
BEFORE UPDATE ON "IcuObservation"
BEGIN
    SELECT RAISE(ABORT, 'ICU observations are append-only');
END;

CREATE TRIGGER "IcuObservation_no_delete"
BEFORE DELETE ON "IcuObservation"
BEGIN
    SELECT RAISE(ABORT, 'ICU observations are append-only');
END;

CREATE TRIGGER "IcuAcknowledgement_no_update"
BEFORE UPDATE ON "IcuAcknowledgement"
BEGIN
    SELECT RAISE(ABORT, 'ICU acknowledgements are append-only');
END;

CREATE TRIGGER "IcuAcknowledgement_no_delete"
BEFORE DELETE ON "IcuAcknowledgement"
BEGIN
    SELECT RAISE(ABORT, 'ICU acknowledgements are append-only');
END;

COMMIT;
