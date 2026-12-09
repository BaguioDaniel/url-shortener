/**
 * Records how each click arrived: "link" (someone opened the short link) or
 * "qr" (someone scanned the link's QR code, which points at /<slug>?src=qr).
 * Existing rows become "link" through the default.
 *
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = async function (knex) {
  if (!(await knex.schema.hasColumn("url_clicks", "source"))) {
    await knex.schema.alterTable("url_clicks", (t) => {
      t.string("source", 16).notNullable().defaultTo("link");
    });
  }
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = async function (knex) {
  if (await knex.schema.hasColumn("url_clicks", "source")) {
    await knex.schema.alterTable("url_clicks", (t) => {
      t.dropColumn("source");
    });
  }
};
