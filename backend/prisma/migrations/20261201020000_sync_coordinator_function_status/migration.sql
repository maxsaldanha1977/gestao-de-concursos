UPDATE "CoordinatorFunction" coordinator_function
SET "active" = false
WHERE coordinator_function."active" = true
  AND EXISTS (
      SELECT 1
      FROM "JobFunction" event_function
      WHERE event_function."coordinatorFunctionId" = coordinator_function."id"
        AND event_function."active" = false
  );

UPDATE "JobFunction" event_function
SET "active" = coordinator_function."active"
FROM "CoordinatorFunction" coordinator_function
WHERE event_function."coordinatorFunctionId" = coordinator_function."id"
  AND event_function."active" IS DISTINCT FROM coordinator_function."active";
