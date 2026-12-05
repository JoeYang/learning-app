package lowlatency.dispatch;

/**
 * A fee strategy: how much a venue charges for a trade. All amounts are in cents, so the arithmetic
 * is in integers. Several implementations share this interface, which is exactly what makes a
 * call through it a question for the JIT.
 */
public interface FeeModel {
    /** The fee for a trade of this notional. A rebate is a negative fee. */
    long feeCents(long notionalCents);

    // snippet:flat
    final class Flat implements FeeModel {
        private final long cents;

        public Flat(long cents) {
            this.cents = cents;
        }

        @Override
        public long feeCents(long notionalCents) {
            return cents;
        }
    }
    // end-snippet:flat

    /** A fee of so many basis points of the notional: one basis point is a hundredth of a percent. */
    final class Basis implements FeeModel {
        private final long basisPoints;

        public Basis(long basisPoints) {
            this.basisPoints = basisPoints;
        }

        @Override
        public long feeCents(long notionalCents) {
            return notionalCents * basisPoints / 10_000;
        }
    }

    /** 30 basis points on the first 1,000,000 cents, and 20 on the rest. */
    final class Tiered implements FeeModel {
        @Override
        public long feeCents(long notionalCents) {
            if (notionalCents <= 1_000_000) {
                return notionalCents * 30 / 10_000;
            }
            return 3_000 + (notionalCents - 1_000_000) * 20 / 10_000;
        }
    }

    /** A maker rebate: the venue pays the trader, so the fee is negative. */
    final class MakerRebate implements FeeModel {
        private final long basisPoints;

        public MakerRebate(long basisPoints) {
            this.basisPoints = basisPoints;
        }

        @Override
        public long feeCents(long notionalCents) {
            return -(notionalCents * basisPoints / 10_000);
        }
    }

    /** One call site, in a shared helper: every caller adds to its profile. */
    // snippet:total
    static long total(FeeModel model, long[] notionals) {
        long sum = 0;
        for (long notional : notionals) {
            sum += model.feeCents(notional);
        }
        return sum;
    }
    // end-snippet:total
}
