package lowlatency.leaks;

import java.util.Arrays;

/** The fix: the orders in the order in which they arrived, which the log decides. */
final class ArrivalOpen implements Open {
    private long[] ids = new long[16];
    private int size;

    @Override
    public void add(long id) {
        if (indexOf(id) >= 0) {
            return;
        }
        if (size == ids.length) {
            ids = Arrays.copyOf(ids, 2 * size);
        }
        ids[size++] = id;
    }

    @Override
    public void remove(long id) {
        int i = indexOf(id);
        if (i >= 0) {
            System.arraycopy(ids, i + 1, ids, i, --size - i);
        }
    }

    private int indexOf(long id) {
        for (int i = 0; i < size; i++) {
            if (ids[i] == id) {
                return i;
            }
        }
        return -1;
    }

    @Override
    public long[] ids() {
        return Arrays.copyOf(ids, size);
    }

    @Override
    public Open restored() {
        ArrivalOpen copy = new ArrivalOpen();
        for (long id : ids()) {
            copy.add(id);
        }
        return copy;
    }
}
