package lowlatency.dispatch;

import java.lang.management.ManagementFactory;

/**
 * Runs every behaviour that the slides of session 4 claim. A failure throws, so the JVM exits 1.
 */
public final class Check {
    private Check() {}

    static void expect(boolean ok, String message) {
        if (!ok) {
            throw new AssertionError(message);
        }
    }

    public static void main(String[] args) {
        feeModels();
        totalsThroughOneSharedCallSite();
        everyLegalMove();
        everyRefusedMove();
        valuesMakesACopyAndFromCodeDoesNot();
        transitionsDoNotAllocate();
        System.out.println("dispatch: ok");
    }

    static void feeModels() {
        expect(new FeeModel.Flat(100).feeCents(5_000_000) == 100, "flat is flat");
        expect(new FeeModel.Basis(25).feeCents(1_000_000) == 2_500, "25 basis points of 10,000.00");
        expect(new FeeModel.Tiered().feeCents(1_000_000) == 3_000, "tiered, at the edge of the first tier");
        expect(new FeeModel.Tiered().feeCents(3_000_000) == 3_000 + 4_000, "tiered, over the edge");
        expect(new FeeModel.MakerRebate(20).feeCents(1_000_000) == -2_000, "a rebate is negative");
    }

    static void totalsThroughOneSharedCallSite() {
        long[] notionals = {100_000, 2_000_000, 50_000};
        FeeModel[] models = {
            new FeeModel.Flat(100),
            new FeeModel.Basis(25),
            new FeeModel.Tiered(),
            new FeeModel.MakerRebate(20)
        };
        for (FeeModel model : models) {
            long expected = 0;
            for (long n : notionals) {
                expected += model.feeCents(n);
            }
            expect(FeeModel.total(model, notionals) == expected, "total for " + model.getClass().getSimpleName());
        }
    }

    private static OrderState expectedAfter(OrderState state, OrderState.Event event) {
        switch (state) {
            case NEW, PARTIALLY_FILLED:
                switch (event) {
                    case PARTIAL_FILL:
                        return OrderState.PARTIALLY_FILLED;
                    case FULL_FILL:
                        return OrderState.FILLED;
                    case CANCEL:
                        return OrderState.CANCELLED;
                }
                return null;
            default:
                return null;
        }
    }

    static void everyLegalMove() {
        int legal = 0;
        for (OrderState state : OrderState.values()) {
            for (OrderState.Event event : OrderState.Event.values()) {
                OrderState expected = expectedAfter(state, event);
                if (expected != null) {
                    expect(state.on(event) == expected, state + " on " + event);
                    legal++;
                }
            }
        }
        expect(legal == 6, "two live states, three events each");
        expect(!OrderState.NEW.isTerminal() && !OrderState.PARTIALLY_FILLED.isTerminal(), "live states");
        expect(OrderState.FILLED.isTerminal() && OrderState.CANCELLED.isTerminal(), "terminal states");
    }

    static void everyRefusedMove() {
        int refused = 0;
        for (OrderState state : OrderState.values()) {
            for (OrderState.Event event : OrderState.Event.values()) {
                if (expectedAfter(state, event) != null) {
                    continue;
                }
                try {
                    state.on(event);
                } catch (IllegalStateException e) {
                    expect(e.getMessage().equals(state + " refuses " + event), "message " + e.getMessage());
                    refused++;
                    continue;
                }
                throw new AssertionError(state + " accepted " + event);
            }
        }
        expect(refused == 6, "two terminal states, three events each");
    }

    static void valuesMakesACopyAndFromCodeDoesNot() {
        expect(OrderState.values() != OrderState.values(), "values() is a new array each time");
        expect(OrderState.fromCode(2) == OrderState.FILLED, "code 2 is FILLED");
        expect(OrderState.fromCode(0) == OrderState.NEW, "code 0 is NEW");
    }

    static void transitionsDoNotAllocate() {
        com.sun.management.ThreadMXBean bean =
            (com.sun.management.ThreadMXBean) ManagementFactory.getThreadMXBean();
        OrderState.Event[] events = OrderState.Event.values();
        long sink = 0;
        for (int i = 0; i < 200_000; i++) {
            sink += step(events, i);
        }
        long before = bean.getCurrentThreadAllocatedBytes();
        for (int i = 0; i < 3_000_000; i++) {
            sink += step(events, i);
        }
        long allocated = bean.getCurrentThreadAllocatedBytes() - before;
        expect(sink != 0, "the loop ran");
        expect(allocated < 16 * 1024, "3,000,000 legal moves allocated " + allocated + " bytes");
    }

    private static int step(OrderState.Event[] events, int i) {
        OrderState state = OrderState.fromCode(i & 1);
        return state.on(events[i % 3]).ordinal();
    }
}
