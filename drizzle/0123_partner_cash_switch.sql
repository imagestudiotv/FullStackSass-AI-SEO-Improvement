-- Partners paid in money instead of RepGet credits (stream S8 of 2026-12-16). Additive only: four
-- columns and one new table. Nothing writes to them while PARTNER_PAYOUT_FORM is not "cash", so the day
-- this ships nothing changes for partners.
--
-- partner_profiles.cash_notice_sent_at: when this partner was told, once, that they are now paid in money
-- (the administrator's button on Admin -> Affiliate program). Null: not told.
ALTER TABLE "partner_profiles" ADD COLUMN "cash_notice_sent_at" timestamp;--> statement-breakpoint
-- partner_settlements.paypal_payout_mode, paypal_receiver: who sends this PayPal payout ("automated": RepGet,
-- through PayPal's API; "manual": a person) and the address it was prepared for, both fixed when it is prepared.
-- A manual one may have been sent without RepGet knowing, whatever the settings say later, so it is never
-- released or sent by itself. Null (none exist: PayPal payouts were never on) is treated as manual.
ALTER TABLE "partner_settlements" ADD COLUMN "paypal_payout_mode" text;--> statement-breakpoint
ALTER TABLE "partner_settlements" ADD COLUMN "paypal_receiver" text;--> statement-breakpoint
-- partner_stripe_accounts.open_requests: account creations asked of Stripe with this row's key and not answered
-- "refused". The reservation is forgotten after a refusal only at 0: otherwise one of them may have made the
-- account. Existing rows count as having one, since nothing recorded what became of theirs.
ALTER TABLE "partner_stripe_accounts" ADD COLUMN "open_requests" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
-- partner_credit_topups: credits are granted whole, and a conversion's fraction waits for the next one. Once
-- partners are paid in money there is no next conversion, so what is left (less than one credit) is rounded
-- up to one whole credit, recorded here and counted with the grants, so going back to credits never grants
-- the same fraction twice.
CREATE TABLE "partner_credit_topups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"partner_id" uuid NOT NULL,
	"environment" text NOT NULL,
	"organization_id" text NOT NULL,
	"currency" text NOT NULL,
	"credits" integer NOT NULL,
	"pack_cents" integer NOT NULL,
	"pack_credits" integer NOT NULL,
	"ledger_key" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "partner_credit_topups_amounts_check" CHECK ("partner_credit_topups"."credits" > 0 and "partner_credit_topups"."pack_cents" > 0 and "partner_credit_topups"."pack_credits" > 0)
);
--> statement-breakpoint
ALTER TABLE "partner_credit_topups" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "partner_credit_topups" ADD CONSTRAINT "partner_credit_topups_partner_id_partner_profiles_id_fk" FOREIGN KEY ("partner_id") REFERENCES "public"."partner_profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "partner_credit_topups_ledger_uidx" ON "partner_credit_topups" USING btree ("ledger_key");--> statement-breakpoint
CREATE INDEX "partner_credit_topups_partner_idx" ON "partner_credit_topups" USING btree ("partner_id","environment","currency");
