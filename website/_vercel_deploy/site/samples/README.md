# Sample files for the business version

Made-up businesses and GSTINs, return period November 2026. Upload a pair to
`prototype-business/` (purchase register on the left, GSTR-2B on the right) and run
the reconciliation. The company switches to match the uploaded GSTR-2B.

| Business | GSTIN | Register | GSTR-2B | What it shows |
|---|---|---|---|---|
| Navrang Textiles LLP | 24AAFFN4410C1ZY | `purchase_register_navrang_nov2026.csv` (42 rows) | `GSTR2B_24AAFFN4410C1ZY_112026.json` | A calm month: 39 matched, 2 late, 1 short |
| Sabarmati Foods Pvt Ltd | 24AABCS7731D1ZN | `purchase_register_sabarmati_nov2026.csv` (26 rows) | `GSTR2B_24AABCS7731D1ZN_112026.json` | Same-name suppliers, wrong GSTIN, typo, duplicate |
| Shah Industries Pvt Ltd | 24AAACS4821K1ZG | `purchase_register_shah_nov2026.csv` (369 rows) | `GSTR2B_24AAACS4821K1ZG_112026.json` | A full month with every case |

The files come from the prototype's own generator. To rebuild them after changing it:

    node site/samples/export_samples.mjs file:///<repo>/prototype-business/index.html site/samples
