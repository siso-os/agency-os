# Submit product facts for review

In Settings → Apps, make a **Suggest product facts** key. This grants only `write_specs`. The key cannot call general workspace tools, accept proposals, or edit a product. The workspace checks the issuing person's current permissions on every request.

Send a JSON `POST /goods/specs` to the workspace with the key in the Authorization header as a bearer token. Start with a dry run.

```json
{
  "dry_run": true,
  "products": [
    {
      "sku": "L000",
      "ref": "Specification sheet, page 3",
      "facts": {
        "power": { "value": 1.8, "unit": "kW" },
        "cover": "24 months"
      }
    }
  ]
}
```

Use the field IDs printed on the missing-fields workbook. Send 1 to 500 products with distinct codes and a reference per product. The request limit is 2 MB. Omit unknown facts. A submission never clears values. Units must match the configured measurement type.

The response counts proposed and skipped facts. Ambiguous codes, filled values, invalid units, restricted fields, and repeated or previously refused suggestions are skipped. A dry run saves nothing. Set `dry_run` to `false` to submit. A successful submission with new suggestions also returns a batch ID. A 400 response means the request format needs correction. A 403 response means the key cannot submit. For a 409 response, refresh the proposed facts and retry. A 429 response means to try again later.

In Products → Review facts, select External to review the suggestions. The external history lists batches. Undo restores accepted facts the reviewer can undo, including decisions made on separate pages. It preserves subsequent edits and the source history.
