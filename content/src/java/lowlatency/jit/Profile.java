package lowlatency.jit;

/** A model of a call-site profile, the receiver classes seen; HotSpot keeps its own inside the VM. */
public final class Profile {
  /** How many distinct classes the site has seen. */
  public enum Shape { NONE, ONE, TWO, MANY }

  private final Class<?>[] classes = new Class<?>[8];
  private final long[] counts = new long[8];
  private int distinct;
  private long calls;

  public void record(Object receiver) {
    calls++;
    for (int i = 0; i < distinct; i++) {
      if (classes[i] == receiver.getClass()) {
        counts[i]++;
        return;
      }
    }
    if (distinct < classes.length) {
      classes[distinct] = receiver.getClass();
      counts[distinct++] = 1;
    }
  }

  public Shape shape() {
    return distinct == 0 ? Shape.NONE : distinct == 1 ? Shape.ONE : distinct == 2 ? Shape.TWO : Shape.MANY;
  }

  /** True when one class took more than this percent of all the calls. */
  public boolean dominant(int percent) {
    for (int i = 0; i < distinct; i++) {
      if (counts[i] * 100 > calls * percent) {
        return true;
      }
    }
    return false;
  }
}
