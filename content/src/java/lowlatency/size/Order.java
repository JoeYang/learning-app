package lowlatency.size;

/** A resting order of the book: 41 bytes of fields, and two of them are pointers. */
// snippet:order
final class Order {
    long id;
    long price;
    long time;
    int qty;
    int instrument;
    byte side;
    Order next;
    Order prev;
}
// end-snippet:order
