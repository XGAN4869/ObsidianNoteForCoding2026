# Controller 注解

以 `NoteController.java` 为例。

## 写 Controller 的思路（速记）

极薄，只做「接参 → 调 service → 包 Result」，不写业务。

```java
@RestController                    // 返回 JSON
@RequestMapping("/api/note")       // 路径前缀
@RequiredArgsConstructor          // 注入 service
public class NoteController {
    private final NoteService noteService;

    @GetMapping("/{id}")
    public Result<XxxVO> detail(@PathVariable Long id) {
        return Result.success(noteService.detail(id));
    }

    @PostMapping
    public Result<XxxVO> create(@RequestBody @Valid XxxForm form) {
        return Result.success(noteService.create(form));
    }
}
```

三句口诀：

1. 四件套：`@RestController` + `@RequestMapping` + `@RequiredArgsConstructor` + `private final Service`。
2. 接参三招：URL 用 `@PathVariable`，body 用 `@RequestBody @Valid`，query 用 `@RequestParam`。
3. 返回统一：一律 `Result<T>`，成功 `Result.success(数据)`，无数据 `Result<Void>` + `Result.success()`。

方法命名对齐 HTTP 动词：查 `detail/list`、增 `publish/create`、改 `update`、删 `delete`，对应 `@GetMapping` / `@PostMapping` / `@PutMapping` / `@DeleteMapping`。

---

## `@Tag`

SpringDoc（接口文档注解），对应旧版 Swagger 的 `@Api`。

- `name`：分组名称
- `description`：分组描述

作用：在接口文档页面，把这个控制器下所有接口归到【笔记发布】这个分组里。

```java
@Tag(name = "笔记发布", description = "图文 / 视频笔记发布")
```

## `@RestController`

Spring 注解，= `@Controller` + `@ResponseBody`。

这个类里所有接口的返回值**直接作为 JSON 响应体返回给前端**，不走视图跳转。

```java
@RestController
public class NoteController extends BaseController { ... }
```

## `@RequestMapping("/api/note")`

Spring 请求路由注解：给这个控制器下**全部接口统一加前缀**。

例如类里写 `@PostMapping("/publish")`，完整地址就是 `POST /api/note/publish`。

## `@RequiredArgsConstructor`（Lombok！重点）

和实体上的 `@Data` 是一家，都是 Lombok 注解。

✅ 作用：**编译阶段自动生成一个构造方法，只包含所有 `final` 修饰的成员变量**，用来做**构造器注入**（Spring 推荐的注入方式）。

```java
@RequiredArgsConstructor
public class NoteController extends BaseController {
    private final NoteService noteService;   // ← final，被自动塞进构造器
}
```

编译后等价于你手写了：

```java
public NoteController(NoteService noteService) {
    this.noteService = noteService;
}
```

Spring 启动时发现这个构造器，就会自动把 `NoteService` 的实例传进来（不用 `@Autowired` 写字段注入）。

对比三种注入方式：

| 方式 | 写法 | 评价 |
| --- | --- | --- |
| 构造器注入（本项目用的） | `@RequiredArgsConstructor` + `final` 字段 | 推荐：依赖不可变、方便测试 |
| 字段注入 | `@Autowired private X x;` | 能跑但不利于测试、依赖隐藏 |
| Setter 注入 | `@Autowired` 写在 setter 上 | 少用 |

---

## 其余常见注解（详见 [[Note 四件套执行链路]]）

- `@RequestBody`：把请求体 JSON 反序列化成 Form 对象。
- `@Valid` / `@Validated`：触发 Form 上的校验注解（`@NotNull` 等）。
- `@PathVariable`：取 URL 里的 `{noteId}`。
