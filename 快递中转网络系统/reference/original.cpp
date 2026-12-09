#include <iostream>
#include <string>

using namespace std;

const int INF = 1000000000;

// ==================== 自研顺序表 ====================
template <class T>
class Vector {
private:
    T* data;
    int len;
    int cap;

public:
    Vector() : data(nullptr), len(0), cap(0) {}

    Vector(const Vector& other) : data(nullptr), len(0), cap(0) {
        reserve(other.len);
        for (int i = 0; i < other.len; ++i) {
            push_back(other.data[i]);
        }
    }

    Vector& operator=(const Vector& other) {
        if (this != &other) {
            clear();
            reserve(other.len);
            for (int i = 0; i < other.len; ++i) {
                push_back(other.data[i]);
            }
        }
        return *this;
    }

    ~Vector() {
        delete[] data;
    }

    void reserve(int n) {
        if (n <= cap) return;
        T* nd = new T[n];
        for (int i = 0; i < len; ++i) {
            nd[i] = data[i];
        }
        delete[] data;
        data = nd;
        cap = n;
    }

    void push_back(const T& x) {
        if (len == cap) {
            reserve(cap == 0 ? 4 : cap * 2);
        }
        data[len++] = x;
    }

    void clear() {
        len = 0;
    }

    int size() const {
        return len;
    }

    bool empty() const {
        return len == 0;
    }

    T& operator[](int i) {
        return data[i];
    }

    const T& operator[](int i) const {
        return data[i];
    }
};

// ==================== 自研链式队列 ====================
template <class T>
class Queue {
private:
    struct Node {
        T val;
        Node* next;
        Node(const T& v) : val(v), next(nullptr) {}
    };

    Node* head;
    Node* tail;
    int cnt;

public:
    Queue() : head(nullptr), tail(nullptr), cnt(0) {}

    Queue(const Queue& other) : head(nullptr), tail(nullptr), cnt(0) {
        for (Node* p = other.head; p != nullptr; p = p->next) {
            push(p->val);
        }
    }

    Queue& operator=(const Queue& other) {
        if (this != &other) {
            clear();
            for (Node* p = other.head; p != nullptr; p = p->next) {
                push(p->val);
            }
        }
        return *this;
    }

    ~Queue() {
        clear();
    }

    void push(const T& v) {
        Node* p = new Node(v);
        if (head == nullptr) {
            head = tail = p;
        } else {
            tail->next = p;
            tail = p;
        }
        ++cnt;
    }

    bool pop() {
        if (head == nullptr) return false;
        Node* p = head;
        head = head->next;
        if (head == nullptr) tail = nullptr;
        delete p;
        --cnt;
        return true;
    }

    T front() const {
        return head->val;
    }

    bool empty() const {
        return head == nullptr;
    }

    int size() const {
        return cnt;
    }

    void clear() {
        while (pop()) {}
    }
};

// ==================== 自研哈希表（链地址法） ====================
class HashTable {
private:
    struct Node {
        int key;
        int val;
        Node* next;
        Node(int k, int v) : key(k), val(v), next(nullptr) {}
    };

    Node** table;
    int cap;
    int cnt;

    int hashFunc(int key) const {
        int h = key % cap;
        if (h < 0) h += cap;
        return h;
    }

public:
    HashTable(int c = 257) : cap(c), cnt(0) {
        table = new Node*[cap];
        for (int i = 0; i < cap; ++i) table[i] = nullptr;
    }

    ~HashTable() {
        for (int i = 0; i < cap; ++i) {
            Node* p = table[i];
            while (p != nullptr) {
                Node* q = p->next;
                delete p;
                p = q;
            }
        }
        delete[] table;
    }

    bool insert(int key, int val) {
        if (find(key) != -1) return false;
        int h = hashFunc(key);
        Node* p = new Node(key, val);
        p->next = table[h];
        table[h] = p;
        ++cnt;
        return true;
    }

    int find(int key) const {
        int h = hashFunc(key);
        for (Node* p = table[h]; p != nullptr; p = p->next) {
            if (p->key == key) return p->val;
        }
        return -1;
    }

    bool remove(int key) {
        int h = hashFunc(key);
        Node* p = table[h];
        Node* pre = nullptr;
        while (p != nullptr) {
            if (p->key == key) {
                if (pre == nullptr) table[h] = p->next;
                else pre->next = p->next;
                delete p;
                --cnt;
                return true;
            }
            pre = p;
            p = p->next;
        }
        return false;
    }
};

// ==================== 自研最小堆 ====================
struct HeapNode {
    int dist;
    int v;
};

class MinHeap {
private:
    HeapNode* a;
    int len;
    int cap;

    void swapNode(HeapNode& x, HeapNode& y) {
        HeapNode t = x;
        x = y;
        y = t;
    }

    void up(int i) {
        while (i > 0) {
            int p = (i - 1) / 2;
            if (a[p].dist <= a[i].dist) break;
            swapNode(a[p], a[i]);
            i = p;
        }
    }

    void down(int i) {
        while (true) {
            int l = 2 * i + 1;
            int r = 2 * i + 2;
            int m = i;
            if (l < len && a[l].dist < a[m].dist) m = l;
            if (r < len && a[r].dist < a[m].dist) m = r;
            if (m == i) break;
            swapNode(a[i], a[m]);
            i = m;
        }
    }

public:
    MinHeap(int c = 16) : len(0), cap(c) {
        a = new HeapNode[cap];
    }

    ~MinHeap() {
        delete[] a;
    }

    void reserve(int n) {
        if (n <= cap) return;
        HeapNode* b = new HeapNode[n];
        for (int i = 0; i < len; ++i) b[i] = a[i];
        delete[] a;
        a = b;
        cap = n;
    }

    void push(HeapNode x) {
        if (len == cap) reserve(cap * 2);
        a[len] = x;
        up(len);
        ++len;
    }

    HeapNode top() const {
        return a[0];
    }

    void pop() {
        if (len == 0) return;
        a[0] = a[len - 1];
        --len;
        down(0);
    }

    bool empty() const {
        return len == 0;
    }

    int size() const {
        return len;
    }
};

// ==================== 图与业务结构 ====================
struct Edge {
    int to;
    int weight;
    Edge() : to(-1), weight(0) {}
    Edge(int t, int w) : to(t), weight(w) {}
};

struct Station {
    int id;
    string name;
    Vector<Edge> adj;
    Queue<int> parcels; // 站点待处理包裹ID队列

    Station() : id(-1) {}
    Station(int i, const string& n) : id(i), name(n) {}
};

struct Parcel {
    int id;
    int from;
    int to;
    int status; // 0待收件，1在起点站队列，2已出站

    Parcel() : id(-1), from(-1), to(-1), status(0) {}
    Parcel(int i, int f, int t) : id(i), from(f), to(t), status(0) {}
};

Vector<Station> stations;
HashTable stationIndex;
Vector<Parcel> parcels;
HashTable parcelIndex;

// ==================== 输入辅助 ====================
int readInt(const string& prompt) {
    int x;
    while (true) {
        cout << prompt;
        if (cin >> x) return x;
        cin.clear();
        cin.ignore(10000, '\n');
        cout << "输入非法，请重新输入！\n";
    }
}

// ==================== 站点与线路维护 ====================
bool addStation(int id, const string& name) {
    if (stationIndex.find(id) != -1) {
        cout << "站点编号重复，添加失败！\n";
        return false;
    }
    int idx = stations.size();
    stations.push_back(Station(id, name));
    stationIndex.insert(id, idx);
    cout << "站点添加成功，内部索引=" << idx << "\n";
    return true;
}

bool addRoad(int fromId, int toId, int weight) {
    int u = stationIndex.find(fromId);
    int v = stationIndex.find(toId);

    if (u == -1 || v == -1) {
        cout << "起点或终点站点不存在！\n";
        return false;
    }
    if (fromId == toId) {
        cout << "不允许自环线路！\n";
        return false;
    }
    if (weight <= 0) {
        cout << "线路权值必须为正整数！\n";
        return false;
    }

    for (int i = 0; i < stations[u].adj.size(); ++i) {
        if (stations[u].adj[i].to == v) {
            cout << "重复线路，添加失败！\n";
            return false;
        }
    }

    // 快递中转网络按无向图处理
    stations[u].adj.push_back(Edge(v, weight));
    stations[v].adj.push_back(Edge(u, weight));
    cout << "线路添加成功：" << fromId << " <-> " << toId
         << "，权值=" << weight << "\n";
    return true;
}

bool addParcel(int id, int fromId, int toId) {
    if (parcelIndex.find(id) != -1) {
        cout << "包裹编号重复，添加失败！\n";
        return false;
    }
    if (stationIndex.find(fromId) == -1 || stationIndex.find(toId) == -1) {
        cout << "包裹起点或终点站点不存在！\n";
        return false;
    }
    int idx = parcels.size();
    parcels.push_back(Parcel(id, fromId, toId));
    parcelIndex.insert(id, idx);
    cout << "包裹添加成功，内部索引=" << idx << "\n";
    return true;
}

// ==================== Dijkstra ====================
void dijkstra(int s, int t, int* distOut, int* prevOut) {
    int n = stations.size();
    int* dist = new int[n];
    int* prev = new int[n];
    bool* done = new bool[n];

    for (int i = 0; i < n; ++i) {
        dist[i] = INF;
        prev[i] = -1;
        done[i] = false;
    }

    dist[s] = 0;
    MinHeap heap(n * 2 + 1);
    heap.push(HeapNode{0, s});

    while (!heap.empty()) {
        HeapNode cur = heap.top();
        heap.pop();

        int u = cur.v;
        if (done[u]) continue;
        done[u] = true;

        for (int i = 0; i < stations[u].adj.size(); ++i) {
            Edge e = stations[u].adj[i];
            if (dist[u] + e.weight < dist[e.to]) {
                dist[e.to] = dist[u] + e.weight;
                prev[e.to] = u;
                heap.push(HeapNode{dist[e.to], e.to});
            }
        }
    }

    for (int i = 0; i < n; ++i) {
        distOut[i] = dist[i];
        prevOut[i] = prev[i];
    }

    delete[] dist;
    delete[] prev;
    delete[] done;
}

// ==================== 查询包裹最短路径 ====================
void queryParcelPath(int parcelId) {
    int pidx = parcelIndex.find(parcelId);
    if (pidx == -1) {
        cout << "包裹不存在！\n";
        return;
    }

    Parcel p = parcels[pidx];
    int s = stationIndex.find(p.from);
    int t = stationIndex.find(p.to);

    if (s == -1 || t == -1) {
        cout << "包裹起点或终点站点不存在！\n";
        return;
    }

    int n = stations.size();
    int* dist = new int[n];
    int* prev = new int[n];
    dijkstra(s, t, dist, prev);

    if (dist[t] == INF) {
        cout << "包裹" << parcelId << " 从站点" << p.from
             << " 到站点" << p.to << " 不可达！\n";
    } else {
        cout << "包裹" << parcelId << " 最短配送距离=" << dist[t] << "\n";
        cout << "完整路径：";

        Vector<int> path;
        int cur = t;
        while (cur != -1) {
            path.push_back(cur);
            if (cur == s) break;
            cur = prev[cur];
        }

        if (cur != s) {
            cout << "路径恢复失败！\n";
        } else {
            for (int i = path.size() - 1; i >= 0; --i) {
                int idx = path[i];
                cout << stations[idx].id << "(" << stations[idx].name << ")";
                if (i > 0) cout << " -> ";
            }
            cout << "\n";
        }
    }

    delete[] dist;
    delete[] prev;
}

// ==================== BFS 输出不可达站点 ====================
void showUnreachableStations(int startId) {
    int s = stationIndex.find(startId);
    if (s == -1) {
        cout << "起点站点不存在！\n";
        return;
    }

    int n = stations.size();
    bool* vis = new bool[n];
    for (int i = 0; i < n; ++i) vis[i] = false;

    Queue<int> q;
    q.push(s);
    vis[s] = true;

    while (!q.empty()) {
        int u = q.front();
        q.pop();

        for (int i = 0; i < stations[u].adj.size(); ++i) {
            int v = stations[u].adj[i].to;
            if (!vis[v]) {
                vis[v] = true;
                q.push(v);
            }
        }
    }

    cout << "从站点" << startId << "出发不可达的站点：";
    bool any = false;
    for (int i = 0; i < n; ++i) {
        if (!vis[i]) {
            cout << stations[i].id << "(" << stations[i].name << ") ";
            any = true;
        }
    }
    if (!any) cout << "无";
    cout << "\n";

    delete[] vis;
}

// ==================== 收件 / 出站队列模拟 ====================
void pickupParcel(int parcelId) {
    int pidx = parcelIndex.find(parcelId);
    if (pidx == -1) {
        cout << "包裹不存在！\n";
        return;
    }

    Parcel& p = parcels[pidx];
    if (p.status != 0) {
        cout << "该包裹当前状态不是“待收件”，不能重复收件！\n";
        return;
    }

    int s = stationIndex.find(p.from);
    if (s == -1) {
        cout << "包裹起点站点不存在！\n";
        return;
    }

    stations[s].parcels.push(parcelId);
    p.status = 1;
    cout << "包裹" << parcelId << "已收入站点" << p.from
         << "队列，当前队列长度=" << stations[s].parcels.size() << "\n";
}

void dispatchParcel(int stationId) {
    int s = stationIndex.find(stationId);
    if (s == -1) {
        cout << "站点不存在！\n";
        return;
    }

    if (stations[s].parcels.empty()) {
        cout << "站点" << stationId << "队列为空，无法出站！\n";
        return;
    }

    int parcelId = stations[s].parcels.front();
    stations[s].parcels.pop();

    int pidx = parcelIndex.find(parcelId);
    if (pidx != -1) {
        parcels[pidx].status = 2;
    }

    cout << "站点" << stationId << "出站包裹" << parcelId
         << "，剩余队列长度=" << stations[s].parcels.size() << "\n";
}

// ==================== 负载排行（自研插入排序） ====================
void showLoadRank() {
    int n = stations.size();
    if (n == 0) {
        cout << "当前没有站点！\n";
        return;
    }

    int* idx = new int[n];
    for (int i = 0; i < n; ++i) idx[i] = i;

    for (int i = 1; i < n; ++i) {
        int key = idx[i];
        int j = i - 1;
        while (j >= 0 &&
               stations[idx[j]].parcels.size() < stations[key].parcels.size()) {
            idx[j + 1] = idx[j];
            --j;
        }
        idx[j + 1] = key;
    }

    cout << "站点负载排行（按队列长度降序）：\n";
    for (int i = 0; i < n; ++i) {
        int u = idx[i];
        cout << i + 1 << ". 站点" << stations[u].id
             << "(" << stations[u].name << ")"
             << " 队列长度=" << stations[u].parcels.size() << "\n";
    }

    delete[] idx;
}

// ==================== 异常包裹清单 ====================
void showAbnormalParcels() {
    cout << "异常包裹清单：\n";
    bool any = false;

    for (int i = 0; i < parcels.size(); ++i) {
        Parcel p = parcels[i];
        int s = stationIndex.find(p.from);
        int t = stationIndex.find(p.to);

        if (s == -1 || t == -1) {
            cout << "包裹" << p.id << "：起点或终点站点不存在\n";
            any = true;
            continue;
        }

        int n = stations.size();
        int* dist = new int[n];
        int* prev = new int[n];
        dijkstra(s, t, dist, prev);

        if (dist[t] == INF) {
            cout << "包裹" << p.id << "：从站点" << p.from
                 << "到站点" << p.to << "不可达\n";
            any = true;
        }

        delete[] dist;
        delete[] prev;
    }

    if (!any) cout << "无\n";
}

// ==================== 显示图 ====================
void showGraph() {
    if (stations.empty()) {
        cout << "当前没有站点！\n";
        return;
    }

    cout << "站点与线路：\n";
    for (int i = 0; i < stations.size(); ++i) {
        cout << "站点" << stations[i].id << "(" << stations[i].name << ")";
        for (int j = 0; j < stations[i].adj.size(); ++j) {
            Edge e = stations[i].adj[j];
            cout << " -> " << stations[e.to].id
                 << "(" << stations[e.to].name << ",w=" << e.weight << ")";
        }
        cout << "\n";
    }
}

// ==================== 主菜单 ====================
int main() {
    int choice;

    do {
        cout << "\n===== 快递中转网络与配送路线 =====\n";
        cout << "1. 添加站点\n";
        cout << "2. 添加线路\n";
        cout << "3. 添加包裹\n";
        cout << "4. 查询包裹最短配送路径\n";
        cout << "5. 包裹收入起点站队列\n";
        cout << "6. 站点出站（弹出队首包裹）\n";
        cout << "7. 输出从指定站点不可达站点\n";
        cout << "8. 站点负载排行\n";
        cout << "9. 异常包裹清单\n";
        cout << "10. 显示站点与线路\n";
        cout << "0. 退出\n";

        choice = readInt("请选择：");

        if (choice == 1) {
            int id = readInt("输入站点编号：");
            string name;
            cout << "输入站点名称：";
            cin >> name;
            addStation(id, name);
        } else if (choice == 2) {
            int from = readInt("输入起点站点编号：");
            int to = readInt("输入终点站点编号：");
            int w = readInt("输入线路权值（正整数）：");
            addRoad(from, to, w);
        } else if (choice == 3) {
            int id = readInt("输入包裹编号：");
            int from = readInt("输入起点站点编号：");
            int to = readInt("输入终点站点编号：");
            addParcel(id, from, to);
        } else if (choice == 4) {
            int id = readInt("输入包裹编号：");
            queryParcelPath(id);
        } else if (choice == 5) {
            int id = readInt("输入包裹编号：");
            pickupParcel(id);
        } else if (choice == 6) {
            int sid = readInt("输入站点编号：");
            dispatchParcel(sid);
        } else if (choice == 7) {
            int sid = readInt("输入起点站点编号：");
            showUnreachableStations(sid);
        } else if (choice == 8) {
            showLoadRank();
        } else if (choice == 9) {
            showAbnormalParcels();
        } else if (choice == 10) {
            showGraph();
        } else if (choice == 0) {
            cout << "退出程序。\n";
        } else {
            cout << "无效菜单项，请重新选择！\n";
        }
    } while (choice != 0);

    return 0;
}
