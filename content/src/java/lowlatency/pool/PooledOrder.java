package lowlatency.pool;

/** A small mutable order, the kind of object a hot path would otherwise allocate. */
public final class PooledOrder extends Pooled {
    private long id;
    private long priceTicks;
    private int quantity;
    private Object attachment;

    public void set(long id, long priceTicks, int quantity) {
        requireLive();
        this.id = id;
        this.priceTicks = priceTicks;
        this.quantity = quantity;
    }

    public void attach(Object attachment) {
        requireLive();
        this.attachment = attachment;
    }

    public long id() {
        requireLive();
        return id;
    }

    public long priceTicks() {
        requireLive();
        return priceTicks;
    }

    public int quantity() {
        requireLive();
        return quantity;
    }

    public Object attachment() {
        requireLive();
        return attachment;
    }

    // snippet:reset
    @Override
    protected void reset() {
        id = 0;
        priceTicks = 0;
        quantity = 0;
        attachment = null;
    }
    // end-snippet:reset
}
