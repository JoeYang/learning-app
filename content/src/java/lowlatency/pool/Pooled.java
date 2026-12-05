package lowlatency.pool;

/**
 * Base class of an object that lives in an {@link ObjectPool}. The pool owns {@code inPool}.
 * A pooled object clears itself in {@link #reset()}, and checks {@link #requireLive()} in each
 * accessor, so that a use between release and the next acquire fails fast.
 */
public abstract class Pooled {
    /** True while the object sits in the pool. Only the pool writes it. */
    boolean inPool;

    /** Puts every field back to its blank value, and drops every reference. */
    protected abstract void reset();

    // snippet:guard
    protected final void requireLive() {
        if (inPool) {
            throw new IllegalStateException(
                "use after release");
        }
    }
    // end-snippet:guard
}
