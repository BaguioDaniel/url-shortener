const {
  createOnUpdateTrigger,
  dropOnUpdateTrigger,
  createUpdateAtTriggerFunction,
} = require("../util/db-util");

/**
 * short_urls  - one row per shortened link.
 * url_clicks  - append-only click log used for analytics (1 short_url -> N clicks).
 *
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = async function (knex) {
  if (!(await knex.schema.hasTable("short_urls"))) {
    await knex.schema.createTable("short_urls", (t) => {
      t.uuid("id", { primaryKey: true }).defaultTo(knex.fn.uuid());
      // Unique constraint doubles as the B-tree index used by every redirect lookup.
      t.string("slug", 32).notNullable().unique();
      // URL exactly as the user typed it (before UTM parameters were applied).
      t.text("originalUrl").notNullable();
      // Final redirect target with UTM parameters already applied, so the
      // redirect path never has to build strings.
      t.text("destinationUrl").notNullable();
      t.string("utmSource");
      t.string("utmMedium");
      t.string("utmCampaign");
      t.string("utmTerm");
      t.string("utmContent");
      t.timestamp("expiresAt", { useTz: true }).nullable();
      // Denormalised counter so list views don't need COUNT(*) over url_clicks.
      t.bigInteger("clickCount").notNullable().defaultTo(0);
      t.timestamp("lastAccessedAt", { useTz: true }).nullable();
      t.timestamps(true, true, true);

      t.index(["createdAt"]);
    });

    // Function may not exist yet if the example migrations were removed.
    await createUpdateAtTriggerFunction(knex);
    await createOnUpdateTrigger(knex, "short_urls");
  }

  if (!(await knex.schema.hasTable("url_clicks"))) {
    await knex.schema.createTable("url_clicks", (t) => {
      t.bigIncrements("id").primary();
      t.uuid("shortUrlId").notNullable();
      t.foreign("shortUrlId").references("id").inTable("short_urls").onDelete("CASCADE");
      t.timestamp("clickedAt", { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.text("referrer");
      t.text("userAgent");

      // Supports "clicks for link X ordered/grouped by time" analytics queries.
      t.index(["shortUrlId", "clickedAt"]);
    });
  }
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = async function (knex) {
  await knex.schema.dropTableIfExists("url_clicks");
  if (await knex.schema.hasTable("short_urls")) {
    await dropOnUpdateTrigger(knex, "short_urls");
    await knex.schema.dropTable("short_urls");
  }
};
