#pragma once

#include <deque>
#include <functional>

namespace rakan {

/**
 * Deterministic FIFO job queue executed explicitly via drain().
 */
class JobQueue {
public:
    void enqueue(std::function<void()> job) {
        if (job) jobs_.push_back(std::move(job));
    }

    std::size_t pending() const {
        return jobs_.size();
    }

    std::size_t drain() {
        std::size_t executed = 0;
        while (!jobs_.empty()) {
            auto job = std::move(jobs_.front());
            jobs_.pop_front();
            job();
            ++executed;
        }
        return executed;
    }

private:
    std::deque<std::function<void()>> jobs_;
};

}  // namespace rakan
