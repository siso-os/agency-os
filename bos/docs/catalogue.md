# Bulk changes in Products

Open **Products → More → Bulk changes**. The list covers the last seven days. Expand a line to see who made it, when undo ends and how each value changed. Select products to undo just those, or leave the selection empty to undo every eligible product. A later edit stays in place. The product name and reason appear together.

The person who made a change and an owner can review it. Current rights still apply to each row and field. Price batches check the original price, the current price and the applicable floor again. Supplier decisions and accepted suggestions keep their original history. Product file imports use their existing records. A whole business migration stays in Settings.

To try it in the sample shop, open **Products → Fill in many**, paste two lines into a text column, confirm any replacements and open **Bulk changes**. Undo the first product, reload and undo the second.

In our own checkout, `node bos/bin/catalogue-check.mjs` exercises the owner and buyer workflows in English and Vietnamese, in both themes. An optional directory outside the checkout saves the pictures.

## Split a product

In **Products → More → Split product**, choose a product outside a group and the field that distinguishes its variants. Use **Model** for a name-only difference. Type or paste one variant per line, or open a CSV, TSV or Excel sheet. Use the first sheet without headings. Put the variant first, then the optional code and product name. Pick the row that keeps the original product. Leave its code blank or enter its current code.

Check the preview before confirming. A matching product keeps its name, code and price. Ambiguous codes and duplicate variants stop the split. Original sales, stock and price history remain on the selected product. New products start without stock or a selling price. Open **Waiting for a price** on the split page to price them individually. Only the owner and a deputy split products.

Undo from **Bulk changes** within seven days. If a new variant is already in use, the entire split stays and the affected product is marked. Other later edits are left alone. Run the browser check with an output directory and the final argument `split`.

## Give each colour its own product

**New products from a supplier's list.** One row for each colour already made one product for each. Now a row that lists several ("Black, red, blue" in its colour column, or "(black/red/blue)" in its name) is shown in **Supplier stock → Make them products** with a switch. Switched on, each colour becomes a product with its own code, name and the same price. Switched off, it is one product. What may be one thing in two colours ("black + white", a set of three in three colours, a word that is no colour we know) starts switched off and says why. The supplier's number is for all the colours together, so none of them is "in stock" because of it. A colleague or an assistant who is neither the owner nor a deputy leaves such a row out.

**Products that were made without their colours.** **Products → More → Split product** starts with **May be missing colours**: found in the product's own name or in the supplier's line it is matched to. The sure ones are ticked. Choose the colour that keeps the old product with its code, stock, orders and history, look at the names and codes, then split all that are ticked in one press. A new colour has the same price, cost and facts, no stock and is not on the website. **Undo** on the same page takes the whole press back within seven days; a product whose new colour is already in use stays split.

## Group existing products

In the **Products** list, open a variant row to see individual products, their codes, prices and stock. The row summarises the variants in the current view. Filtering down to a single variant shows the product directly.

Tick two or more ungrouped products from the same table. On a phone, use **More → Choose several**. Choose **One product in several kinds**, choose colour or size, and give each product a distinct value. A group can contain up to 50 products. Open the group and use **Remove from group** on a variant to take it out. Its colour and size remain product facts. Neither operation changes a product's name, code, price or stock.

**Bulk changes** records grouping and removal separately. Undo the relevant change there within seven days. Run the browser check with an output directory and the final argument `groups` to exercise both list layouts.
