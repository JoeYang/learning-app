package lowlatency.leaks;

import java.util.HashSet;
import java.util.Set;

/** The leak: the order of the ids depends on how the table grew, and not only on what is in it. */
final class HashOpen implements Open {
    private final Set<Long> ids = new HashSet<>();

    @Override
    public void add(long id) {
        ids.add(id);
    }

    @Override
    public void remove(long id) {
        ids.remove(id);
    }

    @Override
    public long[] ids() {
        return ids.stream().mapToLong(Long::longValue).toArray();
    }

    @Override
    public Open restored() {
        HashOpen copy = new HashOpen();
        for (long id : ids()) {
            copy.add(id);
        }
        return copy;
    }
}
