package lowlatency.pool;

/**
 * A pool for one thread only, over an array that is filled once at start-up. The free objects
 * are a stack: {@code release} pushes and {@code acquire} pops, so the object that was released
 * last is the one that comes back, and it is the most likely to still be in the cache. There is
 * no lock and no compare-and-swap, because only one thread ever calls it.
 *
 * <p>The pool never allocates after the constructor, and it never grows. When it is empty it
 * throws: an empty pool means that something was acquired and never released.
 */
public final class ObjectPool<T extends Pooled> {
    private final T[] free;
    private int top;

    /** Takes the objects that the caller has already made. The array is copied. */
    public ObjectPool(T[] objects) {
        this.free = objects.clone();
        this.top = free.length;
        for (T object : free) {
            object.reset();
            object.inPool = true;
        }
    }

    // snippet:acquire
    public T acquire() {
        if (top == 0) {
            throw new IllegalStateException("pool exhausted");
        }
        T object = free[--top];
        object.inPool = false;
        return object;
    }
    // end-snippet:acquire

    // snippet:release
    public void release(T object) {
        if (object.inPool) {
            throw new IllegalStateException("double release");
        }
        object.reset();
        object.inPool = true;
        free[top++] = object;
    }
    // end-snippet:release

    /** How many objects are out: acquired and not yet released. */
    public int outstanding() {
        return free.length - top;
    }

    // snippet:leak
    public void requireNoneOutstanding() {
        if (outstanding() != 0) {
            throw new IllegalStateException(
                outstanding() + " objects were never released");
        }
    }
    // end-snippet:leak
}
