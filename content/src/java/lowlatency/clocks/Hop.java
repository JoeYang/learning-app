package lowlatency.clocks;

/** What can be said about the way between two machines, each with a clock of its own. */
final class Hop {
    private Hop() {}

    /** One way: the true delay, plus however far the receiver's clock is ahead of the sender's. */
    static long oneWay(long sentOnTheirs, long receivedOnOurs) {
        return receivedOnOurs - sentOnTheirs;
    }

    /** There and back, all on our clock, less the time they say they held it, all on theirs. */
    static long roundTrip(long sent, long theyGot, long theySent, long received) {
        return (received - sent) - (theySent - theyGot);
    }
}
