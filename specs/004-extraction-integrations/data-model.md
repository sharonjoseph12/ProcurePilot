# Data Model: Extraction and Integrations

All new tables carry `org_id` and text UUID primary keys.

## organizations (updated columns)

| Column | Type | Notes |
|---|---|---|
| inbound_webhook_token | text | nullable per-org token for `/api/webhooks/inbound` |
| whatsapp_phone_id | text | default `""`, optional Meta Cloud phone_number_id mapped to this org |
| inbound_email | text | default `""`, optional forwarding email address mapped to this org |

## document_uploads

| Column | Type | Notes |
|---|---|---|
| id | text PK | UUID |
| org_id | text FK organizations | indexed |
| kind | text | `quote` \| `invoice` |
| requirement_id | text FK requirements | nullable |
| po_id | text FK purchase_orders | nullable |
| supplier_id | text FK suppliers | nullable |
| file_name | text | original sanitized filename |
| mime_type | text | `application/pdf`, `image/png`, `image/jpeg`, `image/webp` |
| byte_size | integer | > 0, <= 8 MB |
| sha256 | text | hex digest |
| storage_path | text | relative disk path under upload root |
| status | text | `extracted` \| `needs_review` \| `confirmed` \| `dismissed` |
| provider | text | `deterministic_pdf` \| `deterministic_text` \| `gemini` \| `openai` \| `none` |
| extracted_text | text | default `""` |
| extracted_json | text | JSON draft fields |
| warning_text | text | default `""` |
| linked_entity_type | text | nullable (`quote` \| `invoice`) |
| linked_entity_id | text | nullable |
| uploaded_by | text FK users | nullable (null when inbound webhook) |
| created_at, updated_at | text | UTC |

## inbound_messages

| Column | Type | Notes |
|---|---|---|
| id | text PK | UUID |
| org_id | text FK organizations | indexed |
| channel | text | `whatsapp` \| `email` |
| external_message_id | text | unique per `(org_id, channel, external_message_id)` |
| sender_address | text | phone or email |
| supplier_id | text FK suppliers | nullable if unmatched |
| document_id | text FK document_uploads | nullable |
| subject | text | default `""` |
| body | text | raw message text |
| status | text | `pending_review` \| `confirmed` \| `dismissed` |
| parsed_json | text | JSON draft quote fields |
| received_at | text | UTC |

## outbound_messages

| Column | Type | Notes |
|---|---|---|
| id | text PK | UUID |
| org_id | text FK organizations | indexed |
| entity_type | text | `outreach` \| `negotiation_round` |
| entity_id | text | |
| supplier_id | text FK suppliers | |
| channel | text | `whatsapp` \| `email` |
| recipient | text | phone or email |
| body | text | sent message text |
| status | text | `sent` \| `failed` |
| provider_message_id | text | default `""` |
| error_message | text | default `""` |
| created_by | text FK users | |
| created_at, updated_at | text | UTC |

## notifications

| Column | Type | Notes |
|---|---|---|
| id | text PK | UUID |
| org_id | text FK organizations | indexed |
| recipient_role | text | `all` \| `owner` |
| kind | text | `approval_needed` \| `delay` \| `discrepancy` \| `inbound_message` |
| title | text | concise heading |
| body | text | details |
| link_url | text | app path |
| entity_type | text | |
| entity_id | text | |
| dedupe_key | text | nullable unique per `(org_id, dedupe_key)` when present |
| read_at | text | nullable UTC |
| created_at | text | UTC |
