package lowlatency.ring;

import java.lang.invoke.MethodHandles;
import java.lang.invoke.VarHandle;

/** 120 bytes of padding in front of the field that matters. */
class LeftPadding {
    // snippet:padding
    protected long p01, p02, p03, p04, p05, p06, p07, p08,
        p09, p10, p11, p12, p13, p14, p15;
    // end-snippet:padding
}

/** The one field, in a class between two padded ones: a subclass's fields come after its superclass's. */
class SequenceValue extends LeftPadding {
    /** Only ever touched through the VarHandle of {@link Sequence}. */
    protected long value = -1L;
}

/** 120 bytes of padding behind it. */
class RightPadding extends SequenceValue {
    protected long q01, q02, q03, q04, q05, q06, q07, q08,
        q09, q10, q11, q12, q13, q14, q15;
}

/**
 * A sequence number that one thread writes and other threads read: a cursor of a ring. It has the
 * cache line to itself, so that a write to it does not slow a thread that works on a neighbour.
 */
public final class Sequence extends RightPadding {
    private static final VarHandle VALUE;

    static {
        try {
            VALUE = MethodHandles.lookup()
                .findVarHandle(SequenceValue.class, "value", long.class);
        } catch (ReflectiveOperationException e) {
            throw new ExceptionInInitializerError(e);
        }
    }

    // snippet:sequence
    public long getAcquire() {
        return (long) VALUE.getAcquire(this);
    }

    public void setRelease(long next) {
        VALUE.setRelease(this, next);
    }
    // end-snippet:sequence
}
