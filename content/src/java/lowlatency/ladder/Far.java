package lowlatency.ladder;

import java.util.Map;
import java.util.TreeMap;

/** The levels that the window does not cover, in the standard sorted map. It allocates. */
final class Far {
    private final TreeMap<Long, Long> levels = new TreeMap<>();

    void add(long price, long qty) {
        levels.merge(price, qty, Long::sum);
    }

    void take(long price, long qty) {
        long left = sizeAt(price) - qty;
        if (left < 0) {
            throw new IllegalArgumentException("only " + (left + qty) + " at " + price);
        }
        if (left == 0) {
            levels.remove(price);
        } else {
            levels.put(price, left);
        }
    }

    long sizeAt(long price) {
        return levels.getOrDefault(price, 0L);
    }

    long best() {
        return levels.isEmpty() ? Ladder.NONE : levels.lastKey();
    }

    int levels() {
        return levels.size();
    }

    /** Gives the ladder the levels that its new window covers. */
    void moveInto(Ladder ladder, long from, long to) {
        Map<Long, Long> inside = levels.subMap(from, to);
        Map<Long, Long> moved = new TreeMap<>(inside);
        inside.clear();
        moved.forEach(ladder::add);
    }
}
