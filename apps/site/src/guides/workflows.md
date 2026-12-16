A workflow starts with one trigger and continues through an ordered list of steps. Trigloop saves the workflow definition as JSON.

## Choose a trigger

A webhook receives an HTTP request. A schedule starts a run at a chosen time. Polling triggers check an API for new items and record a cursor between checks. Disable the workflow to stop new trigger events.

## Map data between steps

Choose an output in the data picker to insert a path such as `{{trigger.body.email}}` or `{{steps.s2.output.value}}`. A whole-field path preserves the original value type. A path inside a longer string inserts text. Templates use named helpers and data paths.

## Test before enabling

Use a sample event and inspect each step. A test can send real requests or write to a connected service. Use a test account while building. Review credentials and destinations before enabling the workflow.

## Review changes in Git

Save a workflow as a JSON file with a name and definition. See the [demo file](https://github.com/tanzir71/trigloop/blob/main/fixtures/demo.json) for a complete example. Use the [CLI](/docs/cli/) to apply it. Exclude keys, webhook URLs and sample customer data from version control.
