package lowlatency.layout;

/** The book as arrays: all prices side by side, all sizes side by side, made once. */
final class ArrayBook implements Book {
    private final long[] prices;
    private final long[] sizes;
    /** The number of levels in use. */
    private int n;

    ArrayBook(int capacity) {
        prices = new long[capacity];
        sizes = new long[capacity];
    }

    @Override
    public void add(long price, long size) {
        int i = 0;
        while (i < n && prices[i] > price) {
            i++;
        }
        if (i < n && prices[i] == price) {
            sizes[i] += size;
            return;
        }
        if (n == prices.length) {
            throw new IllegalStateException("book full");
        }
        System.arraycopy(prices, i, prices, i + 1, n - i);
        System.arraycopy(sizes, i, sizes, i + 1, n - i);
        prices[i] = price;
        sizes[i] = size;
        n++;
    }

    @Override
    // snippet:array-find
    public long sizeAt(long price) {
        for (int i = 0; i < n; i++) {
            if (prices[i] == price) {
                return sizes[i];
            }
        }
        return 0;
    }
    // end-snippet:array-find

    @Override
    public int levels() {
        return n;
    }

    @Override
    public long best() {
        if (n == 0) {
            throw new IllegalStateException("empty book");
        }
        return prices[0];
    }
}
