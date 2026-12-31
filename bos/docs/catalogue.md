# Bulk changes in Products

Open **Products → More → Bulk changes**. The list covers the last seven days. Expand a line to see who made it, when undo ends and how each value changed. Select products to undo just those, or leave the selection empty to undo every eligible product. A later edit stays in place. The product name and reason appear together.

The person who made a change and an owner can review it. Current rights still apply to each row and field. Price batches check the original price, the current price and the applicable floor again. Supplier decisions and accepted suggestions keep their original history. Product file imports use their existing records. A whole business migration stays in Settings.

To try it in the sample shop, open **Products → Fill in many**, paste two lines into a text column, confirm any replacements and open **Bulk changes**. Undo the first product, reload and undo the second.

In our own checkout, `node bos/bin/catalogue-check.mjs` exercises the owner and buyer workflows in English and Vietnamese, in both themes. An optional directory outside the checkout saves the pictures.

## Split a product

In **Products → More → Split product**, choose a product outside a group and the field that distinguishes its variants. Use **Model** for a name-only difference. Type or paste one variant per line, or open a CSV, TSV or Excel sheet. Use the first sheet without headings. Put the variant first, then the optional code and product name. Pick the row that keeps the original product. Leave its code blank or enter its current code.

Check the preview before confirming. A matching product keeps its name, code and price. Ambiguous codes and duplicate variants stop the split. Original sales, stock and price history remain on the selected product. New products start without stock or a selling price. Open **Waiting for a price** on the split page to price them individually. **May be missing colours** is a list of possible combinations in product names. A two-tone finish may be one product, so the list makes no changes.

Undo from **Bulk changes** within seven days. If a new variant is already in use, the entire split stays and the affected product is marked. Other later edits are left alone. Run the browser check with an output directory and the final argument `split`.

## Group existing products

In the **Products** list, open a variant row to see individual products, their codes, prices and stock. The row summarises the variants in the current view. Filtering down to a single variant shows the product directly.

Tick two or more ungrouped products from the same table. On a phone, use **More → Choose several**. Choose **One product in several kinds**, choose colour or size, and give each product a distinct value. A group can contain up to 50 products. Open the group and use **Remove from group** on a variant to take it out. Its colour and size remain product facts. Neither operation changes a product's name, code, price or stock.

**Bulk changes** records grouping and removal separately. Undo the relevant change there within seven days. Run the browser check with an output directory and the final argument `groups` to exercise both list layouts.
