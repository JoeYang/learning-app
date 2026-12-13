package lowlatency.layout;

/** The book as a chain: one object for each level, and each level points to the next. */
final class ChainBook implements Book {
    private static final class Level {
        final long price;
        long size;
        Level next;

        Level(long price, long size) {
            this.price = price;
            this.size = size;
        }
    }

    private Level best;
    private int count;

    @Override
    public void add(long price, long size) {
        Level prev = null;
        Level l = best;
        while (l != null && l.price > price) {
            prev = l;
            l = l.next;
        }
        if (l != null && l.price == price) {
            l.size += size;
            return;
        }
        Level made = new Level(price, size);
        made.next = l;
        if (prev == null) {
            best = made;
        } else {
            prev.next = made;
        }
        count++;
    }

    @Override
    // snippet:chain-find
    public long sizeAt(long price) {
        Level l = best;
        while (l != null) {
            if (l.price == price) {
                return l.size;
            }
            l = l.next;
        }
        return 0;
    }
    // end-snippet:chain-find

    @Override
    public int levels() {
        return count;
    }

    @Override
    public long best() {
        if (best == null) {
            throw new IllegalStateException("empty book");
        }
        return best.price;
    }
}
