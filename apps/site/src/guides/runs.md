Each run records its trigger event, workflow version and step attempts. Use the run log to find the step that stopped a workflow.

## Inspect attempts

Open a run and expand a step to compare input, output and timing. For an HTTP action, check the status code and response. Connection secrets are redacted. Literal values you put directly in a request may be recorded.

## Recover safely

The worker checkpoints completed work. It can retry transient failures and resume after a delay. If a process stops during a request that could have side effects, check the provider before repeating an operation marked **unknown**.

## Replay an event

Replay starts a fresh run from the original event using the current definition. Previously successful actions can run again. Check for duplicate writes first. A dead execution job can also be redriven to resume queued work.

## Retention

The default run retention period is 30 days. Set `RUN_RETENTION_DAYS` to change it. Uploaded files expire after seven days.
