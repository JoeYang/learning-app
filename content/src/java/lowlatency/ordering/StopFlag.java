package lowlatency.ordering;

/** A worker that loops until another thread asks it to stop. */
final class StopFlag implements Runnable {
  // snippet:stop
  private volatile boolean stop;

  public void run() {
    while (!stop) {
      Thread.onSpinWait();
    }
  }

  void halt() {
    stop = true;
  }
  // end-snippet:stop
}
