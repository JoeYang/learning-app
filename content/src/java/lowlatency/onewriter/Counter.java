package lowlatency.onewriter;

import java.lang.invoke.MethodHandles;
import java.lang.invoke.VarHandle;

/** 120 bytes of padding in front of the field that matters. */
class FrontPad {
  long p01, p02, p03, p04, p05, p06, p07, p08, p09, p10, p11, p12, p13, p14, p15;
}

/** The one field. A subclass's fields are laid out after its superclass's. */
class Cell extends FrontPad {
  long value;
}

/** 120 bytes of padding behind it. */
class BackPad extends Cell {
  long q01, q02, q03, q04, q05, q06, q07, q08, q09, q10, q11, q12, q13, q14, q15;
}

/**
 * A cursor that one thread writes and another thread reads. The padding keeps it alone on its
 * cache line, so a write to it does not slow a thread that works on its neighbour.
 */
final class Counter extends BackPad {
  private static final VarHandle VALUE;

  static {
    try {
      VALUE = MethodHandles.lookup().findVarHandle(Cell.class, "value", long.class);
    } catch (ReflectiveOperationException e) {
      throw new ExceptionInInitializerError(e);
    }
  }

  /** The owner reads its own cursor with no ordering at all. */
  long plain() {
    return (long) VALUE.get(this);
  }

  /** The other thread reads it with an acquire read. */
  long acquire() {
    return (long) VALUE.getAcquire(this);
  }

  /** The owner moves it with an ordered write. */
  void release(long next) {
    VALUE.setRelease(this, next);
  }
}
