## Handler

ShouldBindJSON  =  请求 → 内存

service/repo    =  内存 → 数据库

c.JSON          =  内存 → 响应前端

```go
r.POST("/loginJSON", func(c *gin.Context) { ... })
//      ↑ 路径         ↑ 这个闭包就是 handler

```



## 异常处理

**error 是值，可以被预判的报错，panic 是灾难,程序bug 不可修复的。**

启动配置缺失：`log.Fatal` 更多 | 场景：一次性脚本如 cmd\initdb，如果 dns 读不到直接 fatal不要继续往下跑配置

## 切片 slice

```go
s := "abc"
b := []byte(s)   // 新分配一个数组，把 'a','b','c' 复制进去
b[0] = 'A'       // 合法，s 仍是 "abc"
```

Slice 考点，内部自带 array(元素指针) len cap, 不需要写成 \*\[]T，正常情况下我们需要 \*或者用 & 是为了将查询结果写回对象

## 环境变量

* `$dotenv` 是「编辑器插件直接读 `.env` 文件」

* `os.Getenv` 是「Go 程序读进程环境变量」

* `godotenv.Load()` 负责把前者提到的文件灌进后者。三者共享同一个 `.env`，但运行在**两个不同的进程**里，互不感知。



## 常用api

string.Fields = split，按照空格切分 \[xx,xxx]



## 中间件

https://gin-gonic.com/zh-cn/docs/middleware/custom-middleware/

c.Set():存的是**一个键值对**，位置在「**本次请求的 `gin.Context` 对象内部的一张 map**」里

```go
type Context struct {
    Request *http.Request
    Writer  ResponseWriter
    // ...
    Keys map[string]any   // ← 就在这
    // ...
}
```

```go
请求进来
  │
  ├─ gin 从 sync.Pool 取一个 Context（或新建）
  ├─ 绑定 c.Request / c.Writer
  ├─ 执行中间件：c.Set → 在 c.Keys map 里写一条
  ├─ 执行 handler：c.Get → 从同一个 map 读
  ├─ 写响应
  └─ 请求结束：Context 归还池，reset() 里 c.Keys = nil
                    ↓
              这张 map 没人引用 → 被 GC 回收

```

## 外键

`foreignKey` 标签永远写在发起关联的那一侧的结构体字段上，用来指明"我这个结构体里哪个字段是外键"。

`constraint` 标签用来设置数据库层面的外键约束行为。它决定当你删除被关联的那条“父记录”时，数据库该怎么处理这条“子记录”（也就是 `Article`）

```go
AuthorID uint `gorm:"not null;index"`
//foreignKey 标签永远写在发起关联的那一侧的结构体字段上，用来指明"我这个结构体里哪个字段是外键"。
Author User `gorm:"foreignKey:AuthorID;constraint:OnDelete:RESTRICT;"`
//so, Author 字段不会出现在数据库表中
```

```go
Article.Author (类型 User) → User.TableName() = "t_user" → User 主键 = ID
⇒ articles.author_id  REFERENCES t_user(id)
```



## Goroutine 协程

https://www.topgoer.com/%E5%B9%B6%E5%8F%91%E7%BC%96%E7%A8%8B/goroutine.html

goroutine的概念类似于线程（语言层面的真正还是落到操作系统的线程中实现高并发）

⭐意义：打破代码串行执行实现任务的并发执行。

⭐场景：IO密集型任务，后台任务，异步通知，网关操作

1. goroutine 奉行通过通信 Channel 来共享内存，而不是共享内存来通信（解释：传统共享内存，通信要**加锁。&#x20;**&#x67;oroutine 独占这个变量）

2. Goroutine 不仅能并发还能并行操作

3. 你不需要去自己写进程、线程、协程

```go
// go run ./cmd/initdb
package main

import (
    "fmt"
    "sync"
)

var wg sync.WaitGroup

func hello(i int) {
    defer wg.Done() // goroutine结束就登记-1
    fmt.Println("Hello Goroutine!", i)
}

// main 主 goroutine，主 gorouting 执行完了其他 goroutine 就停了
func main() {

    for i := 0; i < 10; i++ {
        wg.Add(1) //启动一个goroutine就登记+1
        go hello(i)
    }
    wg.Wait() // 等待所有登记的goroutine都结束,计数器为0
}

```

## GMP

解决直接用操作系统线程解决并发的痛点，<u>切换线程的开销很大</u>，gmp 是**通过用户态**进行切换的，初始栈 2 KB，并且可以轻松扩容缩容

G（协程goroutine，一个任务，**由Go 运行时 runtime 自己调度 m:n**） M(OS 内核线程的虚拟）P（逻辑处理器，管理G，P number 默认 = CPU 逻辑核数）

Relationship：

1. ⭐P与M一般也是一一对应的。他们关系是： P管理着一组G挂载在M上运行（原本没用P，M会被多个G访问要加锁。

   1. M0--P0【256个G最多】，主队列【G、G、G...】，（1）工作窃取，P0 执行完后没G了且主队列也执行完了，就从其他P偷一半的任务 （2）Hand-off 交接：P0 任务阻塞了，P0 会去找其他的 M1交接任务

2. 当一个G长久阻塞在一个M上时，**runtime**会新建一个M，阻塞G所在的P会把其他的G 挂载在新建的M上。

![](images/go-stage01-image.png)



## Channel 通道

1. 无缓冲通道

```go
// 写法A：双向：可读、可写
func worker(ch chan int){
//运行机制：打电话，如果这个 ch 发送了没接收，后续的代码会阻塞
    ch <- 10 //发送1
    ch <- 100 //发送2
    ch <- 1000 //发送3
    close(ch) //关闭通道
}
func main(){ // 主协程
    ch := make(chan int)
    go worker(ch) //传给子协程
    //for 循环会一直等待通道传递数据，所以最后记得关闭
    for val := range ch {
        fmt.Println(val)
       }
      //死锁情况：没for 循环中的 val 接收ch会死锁👆
     time.Sleep(1*time.Second)
}
```

* 有缓冲通道

```go
func worker(ch chan int){
    ch <- 10 //发送1
    ch <- 100 //发送2
    ch <- 1000 //发送3
}
func main(){ // 主协程
     //不会死锁，因为容量提前订好了，[10,100,1000]，如果容量定的不对，多出来的位置需要让 val:= ch 消费第一个10
     ch := make(chan int, 3) //加上了数量就是有缓冲
     go worker(ch) //传给子协程
     time.Sleep(1*time.Second)
}

```

* Select 处理并发竞争和超时

```go
//子协程1
func worker1(ch chan int){
    time.Sleep(50*time.Millsecond)
    ch <- 1 
}
//子协程2
func worker2(ch chan int){
    time.Sleep(30*time.Millsecond)
    ch <- 2 
}
func main(){ // 主协程
     ch1 := make(chan int)
     ch2 := make(chan int)
     go worker1(ch1) //传给子协程
     go worker2(ch2) //传给子协程
     
     //v1 v2,谁先返回执行谁，只会执行其中的一个
     select{
         case num1 := <-ch1
             fmt.Println(num1)
         case num2 := <-ch2
             fmt.Println(num2)
         case <- time.After(40*time.Millsecond)
             fmt.Println("超时了")
     }
     time.Sleep(1*time.Second)
}

```

## 互斥锁与读写锁

1. 互斥锁

都互斥（读和写排列组合）

```go
func worker(menu *[]string, str string,wg *sync.WaitGroup, mu *sync.Mutex){
    defer wg.Done() // goroutine结束就登记-1
    mu.Lock() // 3. mu 是一个令牌，有令牌的人才能使用共享数据 menu
    //临界区================================================================
   *menu = append(*menu,str) // *menu 解引用找到原始 menu 切片
   //临界区================================================================
   mu.Unlock()
}
func main(){ // 主协程
    var wg sync.WaitGroup
    var mu sync.Mutex //2. 互斥锁，同一时间内只能有一个协程操作临界区的共享数据 &menu
    wg.Add(3) //计数器预先 +3，我后面一共要等 3 次 wg.Done ()
    menu :=[]string{"1","2","3"}
    //1. 不能直接传 menu，操作的是副本，但是操作同一个数据会被覆盖👆上锁
    go worker(&menu,"1-1",&wg,&mu)
    go worker(&menu,"2-1",&wg,&mu)
    go worker(&menu,"3-1",&wg,&mu)
    wg.Wait() // wg 计数器被执行完了就会放行
}
```

* 读写锁（场景：读多写少）

**🔓读锁 + 读锁**：共存，并行（多个读一起跑），其他排列组合互斥

```go
// worker：写任务，追加元素 → 需要【写锁 Lock()】
func write(menu *[]string, str string, wg *sync.WaitGroup, mu *sync.RWMutex) {
        defer wg.Done()
        mu.Lock() // 写锁：排他，同一时间只能一个写
        // 临界区：修改共享数据 menu
        *menu = append(*menu, str)
        fmt.Printf("写入：%s，当前menu：%v\n", str, *menu)
        mu.Unlock()
}

// readWorker：读任务，只读取不修改 → 使用【读锁 RLock()】
func readWorker(menu *[]string, tag string, wg *sync.WaitGroup, mu *sync.RWMutex) {
        defer wg.Done()
        mu.RLock() // 读锁：共享，多个goroutine可以同时读
        fmt.Printf("读取[%s]：menu内容 %v\n", tag, *menu)
        mu.RUnlock()
}

func main() {
        var wg sync.WaitGroup
        var mu sync.RWMutex // 读写锁：读共享、写排他
        menu := []string{"1", "2", "3"}

        // 3个写协程
        wg.Add(3)
        go worker(&menu, "1-1", &wg, &mu)
        go write(&menu, "2-1", &wg, &mu)
        go write(&menu, "3-1", &wg, &mu)

        // 再加2个读协程用来演示读锁共享
        wg.Add(2)
        go readWorker(&menu, "读A", &wg, &mu)
        go readWorker(&menu, "读B", &wg, &mu

        wg.Wait()
        fmt.Println("最终menu：", menu)
}
```



## Go Context

控制并发方式：1. WaitGroup 2. Go Context

如何实现 goroutine 的安全退出

```go
package main

import (
        "fmt"
        "time"
)

// 写法B：单向只读，约束权限（工程里标准写法）
func worker(taskCh <-chan string, stopCh <-chan struct{}) {
    //5. 无限循环，除非命中 stopCh 才会 return worker
    for {
        //3. select 监听 case 操作，有变化就执行，没消息就挂着不跑不退出让外面继续执行
        select {
        case <-stopCh:
                fmt.Println("worker 收到停止信号，退出")
                return
        case task, ok := <-taskCh:
                if !ok {
                        fmt.Println("任务通道关闭，worker退出")
                        return
                }
                fmt.Printf("处理任务：%s\n", task)
                time.Sleep(500 * time.Millisecond) // 模拟业务耗时
        }
    }
}

// note： main 是主线程，特殊的 routine，停了内部也会停
func main() {
        //1. 创建初始管道
        taskCh := make(chan string, 5)
        stopCh := make(chan struct{}) // 停止信号通道，struct{} 不占内存

        // 2. 启动工作协程
        go worker(taskCh, stopCh)

        // 4. 往任务通道塞任务
        taskCh <- "任务A"
        taskCh <- "任务B"
        taskCh <- "任务C"

        //模拟业务耗时
        time.Sleep(2 * time.Second)
        close(stopCh) // 6. 给通道打上关闭标记，select 能监听到 stopCh，于是 return

        // 给一点时间让worker退出
        time.Sleep(1 * time.Second)
        fmt.Println("main 结束")
}
```

但是用方式一解决不了 goroutine 里嵌套 goroutine 后取消外层连带取消内层

* 前置知识：

context.Background() 整棵 context 树的根节点

rootCtx, rootCancel := context.WithCancel(父ctx)构造函数&#x20;

**生成新的子上下文 rootCtx【新子上下文会继承父 ctx 的取消信号：父 ctx 一旦取消，它跟着取消】**

**+ 一个取消函数 rootCancel【同时你拿到的 `cancel` 函数，可以手动主动取消这个新 ctx】**

```go
package main

import (
"context"
"fmt"
"time"
)

type Job struct {
     ID string
}

// subTask：worker内部嵌套的子协程
func subTask(ctx context.Context, job Job, subName string) {
        for {
                select {
                case <-ctx.Done():
                    fmt.Printf("✖ %s 停止，原因：%v\n", subName, ctx.Err())
                        return
                default:
                    fmt.Printf("    ▶ %s 正在跑 %s\n", subName, job.ID)
                    time.Sleep(400 * time.Millisecond)
                }
        }
}

// worker 外层协程
func worker(ctx context.Context, taskCh <-chan Job) {
    for {
        select {
        //3. 监听取消，如果没监听到就让 main 中的 rootCancel() 取消
        case <-ctx.Done():
                fmt.Println("✖ worker 收到取消，退出")
                return
        case job, ok := <-taskCh:
                if !ok {
                        fmt.Println("✖ task通道关闭，worker退出")
                        return
                }
                fmt.Printf("▶ worker拿到任务：%s\n", job.ID)

                // 从父ctx派生：WithCancel
                subCtx, subCancel := context.WithCancel(ctx)

                go subTask(subCtx, job, "子任务1")
                go subTask(subCtx, job, "子任务2")

                // 模拟这个job跑1.2s
                time.Sleep(1200 * time.Millisecond)
                subCancel() // 这个job跑完，单独取消它的子ctx，不影响外面
        }
    }
}

func main() {
       //1. 
        rootCtx, rootCancel := context.WithCancel(context.Background()) 
        taskCh := make(chan Job, 2)

        //2. 将新生成的上下文传给 goroutine 里 case <-rootCtx.Done() 监听取消。
        go worker(rootCtx, taskCh)

        taskCh <- Job{ID: "Job01"}

        // 2秒后，main调用rootCancel，根ctx取消
        time.Sleep(2 * time.Second)
        fmt.Println("\n==== main 调用 rootCancel() ====")
        rootCancel() //4. 

        time.Sleep(800 * time.Millisecond)
        fmt.Println("main结束")
}
```

```go
// Context 接口
type Context interface {
        Deadline() (deadline time.Time, ok bool)
        Done() <-chan struct{}
        Err() error
        Value(key any) any
}
```

